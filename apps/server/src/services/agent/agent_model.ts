import type Anthropic from '@anthropic-ai/sdk';
import { askClaude, claudeModelName } from './claude_model';

// Talks to the model behind Fix with AI, Review with AI and review steps: Claude when ANTHROPIC_API_KEY and CLAUDE_MODEL are set,
// otherwise any OpenAI-compatible API (Modal, Ollama's /v1, …) from the FIX_AI_ lines.
// Settings come from the root .env.

export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  // claudeBlocks: the same answer in Claude's own shape, which Claude needs back unchanged
  | { role: 'assistant'; content: string; tool_calls?: ToolCall[]; claudeBlocks?: Anthropic.ContentBlock[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export type ToolDefinition = {
  type: 'function';
  function: { name: string; description: string; parameters: object };
};

export type ModelAnswer = { content: string; toolCalls: ToolCall[]; claudeBlocks?: Anthropic.ContentBlock[] };

type ChatResponse = {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] | null } }[];
};

const MAX_ANSWER_TOKENS = 8192;
const MAX_ATTEMPTS = 3;
// One answer taking longer than this counts as failed
const ANSWER_TIMEOUT_MS = 3 * 60 * 1000;

function readConfig() {
  const baseUrl = process.env.FIX_AI_BASE_URL?.replace(/\/+$/, '');
  const model = process.env.FIX_AI_MODEL;
  if (!baseUrl || !model) return null;
  return { baseUrl, model, apiKey: process.env.FIX_AI_API_KEY };
}

// The model's name, or null when it isn't set up in .env
export function agentModelName(): string | null {
  return claudeModelName() ?? readConfig()?.model ?? null;
}

// Small local models often write the tool call as plain JSON text instead of using tool_calls
function readToolCallFromText(content: string, tools: ToolDefinition[]): ToolCall[] {
  const json = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try {
    const call = JSON.parse(json) as { name?: unknown; arguments?: unknown } | null;
    if (!call || !tools.some((tool) => tool.function.name === call.name)) return [];
    return [
      {
        id: `text_${crypto.randomUUID()}`,
        type: 'function',
        function: { name: String(call.name), arguments: JSON.stringify(call.arguments ?? {}) },
      },
    ];
  } catch {
    return [];
  }
}

// Sends the conversation so far and returns the model's next message.
// `only` is the one tool it should use now. Claude still gets the whole list, because changing it halfway
// through a conversation isn't allowed, so the messages have to ask for that tool too.
export async function askAgentModel(
  messages: ChatMessage[],
  allTools: ToolDefinition[],
  signal: AbortSignal,
  only?: ToolDefinition
): Promise<ModelAnswer> {
  const claude = claudeModelName();
  if (claude) return askClaude(claude, messages, allTools, signal);

  const tools = only ? [only] : allTools;
  const config = readConfig();
  if (!config) throw new Error('The AI model isn’t set up: add ANTHROPIC_API_KEY and CLAUDE_MODEL to .env');

  for (let attempt = 1; ; attempt++) {
    let failure: string;
    let retry = true;
    try {
      const response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]),
        body: JSON.stringify({
          model: config.model,
          messages,
          tools,
          // When only one tool is offered, the model has to call it
          tool_choice: tools.length === 1 ? { type: 'function', function: { name: tools[0]!.function.name } } : 'auto',
          temperature: 0.2,
          max_tokens: MAX_ANSWER_TOKENS,
        }),
      });

      if (response.ok) {
        const message = ((await response.json()) as ChatResponse).choices?.[0]?.message;
        if (message) {
          const content = message.content ?? '';
          const toolCalls = message.tool_calls?.length ? message.tool_calls : readToolCallFromText(content, tools);
          return { content, toolCalls };
        }
        failure = 'it sent an empty answer';
      } else {
        const reason = (await response.text()).slice(0, 300);
        failure = `${response.status} ${reason}`;
        // A billing problem also comes back as 429, and trying again won't fix it
        retry = (response.status === 429 || response.status >= 500) && !/payment|credit|spend limit/i.test(reason);
      }
    } catch (error) {
      signal.throwIfAborted();
      failure = error instanceof Error ? error.message : 'the request failed';
    }

    if (!retry || attempt === MAX_ATTEMPTS) throw new Error(`The AI model couldn’t answer: ${failure}`);
    await Bun.sleep(2000 * attempt);
    signal.throwIfAborted();
  }
}
