import { agentModelName, askAgentModel, type ChatMessage, type ToolDefinition } from '../agent/agent_model';
import { askOllama, OLLAMA_MODEL, type OnTokens } from './ollama';

// Which AI makes the review steps: the same one as Review with AI and Fix with AI,
// or the free one on this machine when OLLAMA_MODEL is set in .env.

// How much text one call may hold. Bigger PRs are split into several calls.
const LOCAL_CHAR_BUDGET = 28_000; // ≈ 7–8K tokens, what fits next to the answer in a local model's memory
const CLOUD_CHAR_BUDGET = 100_000;

const TIMEOUT_MS = 10 * 60 * 1000;

export function usesLocalModel(): boolean {
  return OLLAMA_MODEL !== null;
}

// The model's name, or null when none is set up in .env
export function stepsModelName(): string | null {
  return OLLAMA_MODEL ?? agentModelName();
}

export function stepsCharBudget(): number {
  return usesLocalModel() ? LOCAL_CHAR_BUDGET : CLOUD_CHAR_BUDGET;
}

// Sends one prompt and returns the model's answer in the shape of `schema`.
// onTokens is only called by the local model; the other one answers all at once.
export async function askStepsModel(system: string, prompt: string, schema: object, onTokens?: OnTokens): Promise<unknown> {
  if (OLLAMA_MODEL !== null) return askOllama(OLLAMA_MODEL, system, prompt, schema, onTokens);

  // The only tool on offer, so the answer comes in the schema's shape
  const saveSteps: ToolDefinition = {
    type: 'function',
    function: { name: 'save_steps', description: 'Save the review steps.', parameters: schema },
  };
  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    { role: 'user', content: `${prompt}\n\nAnswer by calling save_steps.` },
  ];
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  // Not every model can be forced to use a tool, so if it only wrote text it gets one reminder
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { content, toolCalls, claudeBlocks } = await askAgentModel(messages, [saveSteps], signal, saveSteps);
    const call = toolCalls[0];
    if (call) {
      try {
        return JSON.parse(call.function.arguments);
      } catch {
        throw new Error('The AI’s answer wasn’t valid. Try again.');
      }
    }
    messages.push(
      { role: 'assistant', content, ...(claudeBlocks ? { claudeBlocks } : {}) },
      { role: 'user', content: 'You didn’t call save_steps. Call it now with the steps.' }
    );
  }
  throw new Error('The AI didn’t answer with review steps. Try again.');
}
