import Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage, ModelAnswer, ToolDefinition } from './agent_model';

// Talks to Claude with ANTHROPIC_API_KEY from the root .env. Every answer is paid from that account's credit.

// The cheapest Claude model. CLAUDE_MODEL in .env picks another one.
const DEFAULT_MODEL = 'claude-haiku-5-5';
// Claude's thinking counts towards this too
const MAX_ANSWER_TOKENS = 32_000;
const ANSWER_TIMEOUT_MS = 5 * 60 * 1000;
// Several conversations run side by side, so a new account can be told to slow down for a moment
const MAX_RETRIES = 4;

let client: Anthropic | null = null;

// The model's name, or null when there's no Claude key in .env
export function claudeModelName(): string | null {
  return process.env.ANTHROPIC_API_KEY ? process.env.CLAUDE_MODEL || DEFAULT_MODEL : null;
}

function getClient(): Anthropic {
  client ??= new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    maxRetries: MAX_RETRIES,
    timeout: ANSWER_TIMEOUT_MS,
  });
  return client;
}

// Claude keeps the system prompt apart, and wants everything between two of its answers in one user message
function toClaudeMessages(messages: ChatMessage[]): { system: string; messages: Anthropic.MessageParam[] } {
  const system: string[] = [];
  const converted: Anthropic.MessageParam[] = [];

  const addForUser = (block: Anthropic.ContentBlockParam) => {
    const last = converted.at(-1);
    if (last?.role === 'user' && Array.isArray(last.content)) last.content.push(block);
    else converted.push({ role: 'user', content: [block] });
  };

  for (const message of messages) {
    if (message.role === 'assistant') {
      // Sent back exactly as it came, because Claude checks that its own thinking wasn't changed
      if (message.claudeBlocks?.length) converted.push({ role: 'assistant', content: message.claudeBlocks });
    } else if (message.role === 'tool') {
      addForUser({ type: 'tool_result', tool_use_id: message.tool_call_id, content: message.content });
    } else if (message.role === 'system') system.push(message.content);
    else addForUser({ type: 'text', text: message.content });
  }

  return { system: system.join('\n\n'), messages: converted };
}

// Says what to do about it, in words that make sense in Trail
function explain(error: unknown, model: string): string {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'Claude took too long to answer. Try again.';
  if (error instanceof Anthropic.APIConnectionError) return 'Trail couldn’t reach Claude. Check your internet connection.';
  if (!(error instanceof Anthropic.APIError)) return error instanceof Error ? error.message : 'Claude couldn’t answer.';

  // Running out of credit comes back with different statuses, so its words are checked too
  if (error.status === 402 || /credit balance|usage limit|spend limit|enforced_spend_limit/i.test(error.message)) {
    return 'Your Claude credit or spend limit is used up. Check Billing on platform.claude.com.';
  }
  if (error.status === 401) return 'Claude didn’t accept the API key. Check ANTHROPIC_API_KEY in .env.';
  if (error.status === 403) return 'This Claude API key isn’t allowed to do that. Check it on platform.claude.com.';
  if (error.status === 404) return `Claude doesn’t have a model called ${model}. Check CLAUDE_MODEL in .env.`;
  if (error.status === 429) return 'Claude is getting too many requests from your account. Wait a minute and try again.';
  if (error.status !== undefined && error.status >= 500) return 'Claude is having problems right now. Try again in a few minutes.';
  return `Claude couldn’t answer: ${error.message.slice(0, 300)}`;
}

// Sends the conversation so far and returns Claude's next message
export async function askClaude(
  model: string,
  messages: ChatMessage[],
  tools: ToolDefinition[],
  signal: AbortSignal
): Promise<ModelAnswer> {
  const conversation = toClaudeMessages(messages);

  let answer: Anthropic.Message;
  try {
    answer = await getClient().messages.create(
      {
        model,
        max_tokens: MAX_ANSWER_TOKENS,
        // Text that was already sent costs a tenth or less the next time
        cache_control: { type: 'ephemeral' },
        system: conversation.system,
        messages: conversation.messages,
        tools: tools.map(({ function: { name, description, parameters } }) => ({
          name,
          description,
          input_schema: parameters as Anthropic.Tool.InputSchema,
        })),
      },
      { signal }
    );
  } catch (error) {
    signal.throwIfAborted();
    throw new Error(explain(error, model), { cause: error });
  }

  if (answer.stop_reason === 'refusal') throw new Error('Claude declined to answer this.');
  // A cut-off tool call may be missing half a file, so it must never run
  if (answer.stop_reason === 'max_tokens') throw new Error('Claude’s answer was too long and got cut off. Try again.');
  if (answer.stop_reason === 'model_context_window_exceeded') throw new Error('This is too much code for Claude to read at once.');

  return {
    content: answer.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n'),
    toolCalls: answer.content.flatMap((block) =>
      block.type === 'tool_use'
        ? [{ id: block.id, type: 'function' as const, function: { name: block.name, arguments: JSON.stringify(block.input) } }]
        : []
    ),
    claudeBlocks: answer.content,
  };
}
