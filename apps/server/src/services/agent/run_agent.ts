import { askAgentModel, type ChatMessage, type ToolDefinition } from './agent_model';
import { describeToolCall, readArguments, runTool } from './agent_tools';
import type { Sandbox } from './sandbox';

// How many times the AI may answer before Trail gives up, unless the task sets its own limit
const DEFAULT_MAX_TURNS = 40;
// With this share of its turns left, the AI is told to wrap up
const WRAP_UP_SHARE = 0.25;
// In the last few turns it can only hand in its answer. More than one, so it can correct a rejected answer.
const FINISH_ONLY_TURNS = 3;

type AgentTask<Result> = {
  sandbox: Sandbox;
  system: string;
  prompt: string;
  tools: ToolDefinition[];
  // The AI calls this one to hand in its answer, which ends the work
  finishTool: ToolDefinition;
  // Checks that answer. A problem is sent back to the AI, so it can correct itself.
  readFinish: (args: Record<string, unknown>) => { value: Result } | { problem: string };
  maxTurns?: number;
  signal: AbortSignal;
  onProgress: (message: string) => void;
};

// Lets the AI use tools in the sandbox, one answer at a time, until it hands in a valid result
export async function runAgent<Result>(task: AgentTask<Result>): Promise<Result> {
  const { sandbox, tools, finishTool, readFinish, maxTurns = DEFAULT_MAX_TURNS, signal, onProgress } = task;
  const wrapUpTurns = Math.ceil(maxTurns * WRAP_UP_SHARE);
  const finishName = finishTool.function.name;
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `${task.system}\n\nYou have ${maxTurns} turns in total. Use several tools in one turn when you can, and call ${finishName} before the turns run out.`,
    },
    { role: 'user', content: task.prompt },
  ];

  // What the AI did in the turn before, to notice when it's going in circles
  let previousCalls = '';

  for (let turn = 0; turn < maxTurns; turn++) {
    const turnsLeft = maxTurns - turn;
    if (turnsLeft === wrapUpTurns) {
      messages.push({
        role: 'user',
        content: `You have ${turnsLeft} turns left. Finish what you are checking now, don't start anything new, then call ${finishName}.`,
      });
    }
    if (turnsLeft === FINISH_ONLY_TURNS) {
      messages.push({
        role: 'user',
        content: `Time is up. Call ${finishName} now with what you know for sure. If something isn't done, don't claim that it is.`,
      });
    }

    onProgress('Thinking…');
    const finishOnly = turnsLeft <= FINISH_ONLY_TURNS;
    const available = finishOnly ? [finishTool] : [...tools, finishTool];
    const { content, toolCalls, claudeBlocks } = await askAgentModel(
      messages,
      [...tools, finishTool],
      signal,
      finishOnly ? finishTool : undefined
    );
    messages.push({
      role: 'assistant',
      content,
      ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      ...(claudeBlocks ? { claudeBlocks } : {}),
    });

    if (toolCalls.length === 0) {
      messages.push({ role: 'user', content: `Use a tool to continue, or call ${finishName} if you are done.` });
      continue;
    }

    const calls = JSON.stringify(toolCalls.map((call) => [call.function.name, call.function.arguments]));
    for (const call of toolCalls) {
      let result: string;
      if (call.function.name === finishName) {
        const args = readArguments(call);
        const answer = args ? readFinish(args) : { problem: 'the arguments were not valid JSON' };
        if ('value' in answer) return answer.value;
        result = `Error: ${answer.problem}. Fix this and call ${finishName} again.`;
      } else if (!available.some((item) => item.function.name === call.function.name)) {
        result = `Error: ${call.function.name} can’t be used now. Call ${finishName}.`;
      } else if (calls === previousCalls) {
        result = `You just did exactly this, and the result is still the same. Do something different, or call ${finishName}.`;
      } else {
        onProgress(describeToolCall(call).slice(0, 120));
        result = await runTool(sandbox, call, tools);
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: result });
    }
    previousCalls = calls;
  }

  throw new Error(`The AI didn’t finish within ${maxTurns} steps. Try again.`);
}
