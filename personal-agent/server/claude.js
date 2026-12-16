/**
 * Claude's write path for the whole app: one bearer token, the Worker
 * secret CLAUDE_WRITE_TOKEN, accepted on every /api/ route in place of a
 * session. It opens the account of the link labelled CLAUDE_INVITE
 * ("yixuan" unless set) and counts as admin everywhere, so Calendar,
 * Sweet Spot, Train of Thought and Targets all take Claude's writes from
 * any device, with no browser and no sign-in.
 *
 * Revoke it by deleting the secret. Without the secret nothing changes.
 */

async function sha256Hex(value) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Compared as hashes, so the time taken says nothing about the token. */
export async function isClaude(request, env) {
  const want = String(env.CLAUDE_WRITE_TOKEN || "");
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
  if (!want || !m) return false;
  const [a, b] = await Promise.all([sha256Hex(m[1]), sha256Hex(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The account Claude writes to, or null if that link does not exist. */
export async function claudeUser(env) {
  const row = await env.DB
    .prepare("SELECT user_id FROM invites WHERE label = ?1 LIMIT 1")
    .bind(String(env.CLAUDE_INVITE || "yixuan"))
    .first();
  return row ? row.user_id : null;
}
