import type { AiPrompt } from '../domain/ai';

/**
 * The one place hr.2earl.com talks to a language model: the Claude Messages API. The key is the
 * `ANTHROPIC_API_KEY` secret; without it AI is simply unavailable. Tests (and a self-hosted
 * gateway) can route requests through the `CLAUDE` service binding instead of the internet.
 * Nothing sent or received is logged or stored.
 */

export const DEFAULT_AI_MODEL = 'claude-sonnet-5-5';
const API_URL = 'https://api.anthropic.com/v1/messages';
const TIMEOUT_MS = 45_000;

export function aiConfigured(env: Env): boolean {
  return typeof env.ANTHROPIC_API_KEY === 'string' && env.ANTHROPIC_API_KEY.length > 0;
}

export type AiResult = { ok: true; text: string } | { ok: false; error: 'ai_unavailable' };

export async function complete(env: Env, prompt: AiPrompt): Promise<AiResult> {
  if (!aiConfigured(env)) return { ok: false, error: 'ai_unavailable' };
  const request = new Request(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY ?? '',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.AI_MODEL || DEFAULT_AI_MODEL,
      max_tokens: prompt.maxTokens,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  try {
    const res = env.CLAUDE ? await env.CLAUDE.fetch(request) : await fetch(request);
    if (!res.ok) return { ok: false, error: 'ai_unavailable' };
    const data = await res.json<{
      content?: { type: string; text?: string }[];
      stop_reason?: string;
    }>();
    const text = (data.content ?? [])
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('')
      .trim();
    if (!text || data.stop_reason === 'refusal') return { ok: false, error: 'ai_unavailable' };
    return { ok: true, text };
  } catch {
    return { ok: false, error: 'ai_unavailable' };
  }
}
