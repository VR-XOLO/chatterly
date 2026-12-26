import { GoogleGenAI } from '@google/genai';

/**
 * Why a request to the model failed. kind is one of:
 * busy (worth another try), quota (used up for today), blocked (refused because of its content)
 * and setup (wrong key or model, which only we can fix).
 */
export class ModelError extends Error {
  name = 'ModelError';

  constructor(kind, code) {
    super(`The model failed: ${kind}, ${code}`);
    this.kind = kind;
    this.code = code;
  }
}

const BLOCKED = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'content_blocked',
]);

/** Keeps only the code. The full error of the SDK can hold the text that was sent. */
export function toModelError({ code, status }) {
  const label = code ?? status ?? 'connection';
  if (BLOCKED.has(code)) return new ModelError('blocked', label);
  if (code === 'quota_exceeded' || status === 402) return new ModelError('quota', label);
  if (status >= 400 && status < 500 && ![408, 409, 429].includes(status)) {
    return new ModelError('setup', label);
  }
  return new ModelError('busy', label);
}

const toStep = ({ role, text }) => ({
  type: role === 'model' ? 'model_output' : 'user_input',
  content: [{ type: 'text', text }],
});

/**
 * The only file that talks to Gemini. Returns null when no key is set. Tests pass a fake with
 * the same stream function.
 */
export function createModel(env) {
  if (!env.GOOGLE_GEMINI_API_KEY) return null;
  const client = new GoogleGenAI({ apiKey: env.GOOGLE_GEMINI_API_KEY });

  return {
    /**
     * messages are { role: 'user' or 'model', text }, oldest first. With a
     * responseSchema the text is JSON of that shape. Yields { text } for each
     * piece, then { usage: { input, output }, isCut } at the end.
     */
    async *stream({ system, messages, maxOutputTokens, responseSchema, signal }) {
      try {
        const events = await client.interactions.create(
          {
            model: env.GEMINI_MODEL,
            system_instruction: system,
            input: messages.map(toStep),
            generation_config: { max_output_tokens: maxOutputTokens },
            ...(responseSchema && {
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: responseSchema,
              },
            }),
            stream: true,
            // Google keeps requests for days unless told not to.
            store: false,
          },
          // ai.service.js decides about trying again.
          { signal, retries: { strategy: 'none' } },
        );
        for await (const event of events) {
          if (event.event_type === 'step.delta' && event.delta.type === 'text') {
            yield { text: event.delta.text };
          } else if (event.event_type === 'error') {
            throw toModelError({ code: event.error?.code });
          } else if (event.event_type === 'interaction.completed') {
            const { status, usage } = event.interaction;
            if (status === 'failed') throw toModelError({ code: 'failed' });
            yield {
              usage: {
                input: usage?.total_input_tokens ?? 0,
                output: (usage?.total_output_tokens ?? 0) + (usage?.total_thought_tokens ?? 0),
              },
              isCut: status !== 'completed',
            };
          }
        }
      } catch (err) {
        if (err instanceof ModelError || signal?.aborted) throw err;
        throw toModelError({ code: err.error?.error?.code, status: err.status });
      }
    },
  };
}
