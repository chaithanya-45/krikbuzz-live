import { complete, activeProvider } from './llm.js';

const ABUSE = [
  /\bf+u+c+k+(?:i+n+g+|e+r+|e+d+)?\b/i,
  /\bshit(?:ty|head)?\b/i,
  /\bbitch(?:es)?\b/i,
  /\bbastard\b/i,
  /\basshole\b/i,
  /\bcunt\b/i,
  /\bdickhead\b/i,
  /\bslut\b/i,
  /\bwhore\b/i,
  /\bnigga\b/i,
  /\bnigger\b/i,
  /\bfaggot\b/i,
  /\bretard(?:ed)?\b/i,
  /\bkill\s+yourself\b/i,
  /\bkys\b/i,
  /\bgo\s+die\b/i,
];

export function containsAbuse(text) {
  const value = String(text || '');
  return ABUSE.some((pattern) => pattern.test(value));
}

export async function moderate(text) {
  if (containsAbuse(text)) return { allow: false, reason: 'abuse' };
  if (!activeProvider()) return { allow: true, reason: 'local' };
  const raw = await complete(
    `You moderate a live cricket fan chat. Reply with only JSON {"block":true} or {"block":false}.
Block abuse, slurs, threats, and sexual harassment.
Do not block cricket criticism, excitement, or banter.
Message: ${JSON.stringify(String(text)).slice(0, 600)}`,
    { timeout: 2500, maxTokens: 30 },
  );
  if (!raw) return { allow: true, reason: 'local' };
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { allow: true, reason: 'local' };
  try {
    const parsed = JSON.parse(match[0]);
    if (parsed.block === true) return { allow: false, reason: 'ai' };
  } catch {
    return { allow: true, reason: 'local' };
  }
  return { allow: true, reason: 'ai' };
}
