import { askAgentModel, type ChatMessage, type ToolDefinition } from './agent_model';
import { describeToolCall, readArguments, runTool } from './agent_tools';
import type { Sandbox } from './sandbox';

// How many times the AI may answer before Trail gives up
const MAX_TURNS = 40;
// With this many turns left, the AI is told to wrap up
const WRAP_UP_TURNS = 10;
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
  signal: AbortSignal;
  onProgress: (message: string) => void;
};

// Lets the AI use tools in the sandbox, one answer at a time, until it hands in a valid result
export async function runAgent<Result>(task: AgentTask<Result>): Promise<Result> {
  const { sandbox, tools, finishTool, readFinish, signal, onProgress } = task;
  const finishName = finishTool.function.name;
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `${task.system}\n\nYou have ${MAX_TURNS} turns in total. Use several tools in one turn when you can, and call ${finishName} before the turns run out.`,
    },
    { role: 'user', content: task.prompt },
  ];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const turnsLeft = MAX_TURNS - turn;
    if (turnsLeft === WRAP_UP_TURNS) {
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
    const available = turnsLeft <= FINISH_ONLY_TURNS ? [finishTool] : [...tools, finishTool];
    const { content, toolCalls } = await askAgentModel(messages, available, signal);
    messages.push({ role: 'assistant', content, ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}) });

    if (toolCalls.length === 0) {
      messages.push({ role: 'user', content: `Use a tool to continue, or call ${finishName} if you are done.` });
      continue;
    }

    for (const call of toolCalls) {
      let result: string;
      if (call.function.name === finishName) {
        const args = readArguments(call);
        const answer = args ? readFinish(args) : { problem: 'the arguments were not valid JSON' };
        if ('value' in answer) return answer.value;
        result = `Error: ${answer.problem}. Fix this and call ${finishName} again.`;
      } else if (!available.some((item) => item.function.name === call.function.name)) {
        result = `Error: ${call.function.name} can’t be used now. Call ${finishName}.`;
      } else {
        onProgress(describeToolCall(call).slice(0, 120));
        result = await runTool(sandbox, call, tools);
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: result });
    }
  }

  throw new Error(`The AI didn’t finish within ${MAX_TURNS} steps. Try again.`);
}
