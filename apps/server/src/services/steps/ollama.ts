// Talks to Ollama, the local AI running on this machine (brew services start ollama).
// Settings come from the root .env; the defaults match the model set up for Trail.
const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'qwen2.5-coder:14b';

// How many tokens the model may hold at once (prompt + answer).
// More = bigger diffs per call, but more memory: ~12K fits a 14B model on a 16 GB Mac.
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX ?? 12288);

// A local model can be slow on a big chunk; give up after 10 minutes
const TIMEOUT_MS = 10 * 60 * 1000;

// One line of Ollama's streamed answer
type OllamaChunk = {
  message?: { content?: string };
  done?: boolean;
  error?: string;
};

// Called while the answer is being written, with how many tokens have arrived so far
export type OnTokens = (count: number) => void;

// Sends one prompt and returns the model's answer, parsed from JSON.
// `schema` is a JSON Schema: Ollama forces the answer into that exact shape.
// The answer is streamed so callers can show progress (onTokens).
export async function askOllama(system: string, prompt: string, schema: object, onTokens?: OnTokens): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: true,
        format: schema,
        // temperature 0 = the same diff gives (nearly) the same steps every time
        options: { num_ctx: NUM_CTX, temperature: 0 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
  } catch (error) {
    throw toOllamaError(error);
  }

  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as OllamaChunk | null;
    throw new Error(`Ollama error: ${body?.error ?? response.status}`);
  }

  // The stream is one JSON object per line, each carrying the next token(s) of the answer
  let content = '';
  let tokens = 0;
  let buffered = '';
  const decoder = new TextDecoder();

  try {
    for await (const bytes of response.body) {
      buffered += decoder.decode(bytes, { stream: true });
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.trim()) continue;
        const chunk = JSON.parse(line) as OllamaChunk;
        if (chunk.error) throw new Error(`Ollama error: ${chunk.error}`);
        if (chunk.message?.content) {
          content += chunk.message.content;
          tokens += 1;
          onTokens?.(tokens);
        }
      }
    }
  } catch (error) {
    throw toOllamaError(error);
  }

  try {
    return JSON.parse(content);
  } catch {
    throw new Error('The local AI returned an answer that wasn’t valid JSON.');
  }
}

function toOllamaError(error: unknown): Error {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return new Error('The local AI took too long to answer. Try a smaller PR or a faster model.');
  }
  if (error instanceof Error && error.message.startsWith('Ollama error')) return error;
  return new Error(`Couldn’t reach Ollama at ${OLLAMA_URL}. Is it running? (brew services start ollama)`);
}
