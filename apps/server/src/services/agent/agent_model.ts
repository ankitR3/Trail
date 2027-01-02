import type Anthropic from '@anthropic-ai/sdk';
import { askClaude, claudeModelName } from './claude_model';

// Talks to the model behind Fix with AI, Review with AI and review steps: Claude.
// Settings (ANTHROPIC_API_KEY and CLAUDE_MODEL) come from the root .env.

export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  // claudeBlocks: the answer in Claude's own shape, which Claude needs back unchanged
  | { role: 'assistant'; claudeBlocks: Anthropic.ContentBlock[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export type ToolDefinition = {
  type: 'function';
  function: { name: string; description: string; parameters: object };
};

export type ModelAnswer = { toolCalls: ToolCall[]; claudeBlocks: Anthropic.ContentBlock[] };

// The model's name, or null when it isn't set up in .env
export function agentModelName(): string | null {
  return claudeModelName();
}

// Sends the conversation so far and returns the model's next message.
// Keep the tools the same through a whole conversation: Claude doesn't allow changing them halfway.
export async function askAgentModel(messages: ChatMessage[], tools: ToolDefinition[], signal: AbortSignal): Promise<ModelAnswer> {
  const model = claudeModelName();
  if (!model) throw new Error('The AI model isn’t set up: add ANTHROPIC_API_KEY and CLAUDE_MODEL to .env');
  return askClaude(model, messages, tools, signal);
}
