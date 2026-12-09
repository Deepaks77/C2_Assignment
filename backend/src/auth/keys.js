// API keys: each key belongs to one team. The keys are written in the .env file.
import '../config.js'; // loads .env

const API_KEYS = [
  { key: process.env.HR_KEY, keyId: 'key-hr', team: 'hr', revoked: false },
  { key: process.env.FINANCE_KEY, keyId: 'key-finance', team: 'finance', revoked: false },
  { key: process.env.GENERAL_KEY, keyId: 'key-general', team: 'general', revoked: false },
  { key: process.env.REVOKED_KEY, keyId: 'key-revoked', team: 'finance', revoked: true }, // cancelled, for testing
];

// Finds the API key in the request headers and checks it.
// The header looks like this: "Authorization: Bearer <key>"
// Success: { ok: true, user: { keyId, team } }
// Failure: { ok: false, reason }   (the reason is only written to the audit log)
export function checkKey(headers) {
  const authorization = headers.authorization || '';
  const key = authorization.replace('Bearer ', '').trim();
  if (!key) return { ok: false, reason: 'missing_key' };

  const entry = API_KEYS.find((item) => item.key === key);
  if (!entry) return { ok: false, reason: 'invalid_key' };
  if (entry.revoked) return { ok: false, reason: 'revoked_key', keyId: entry.keyId };

  return { ok: true, user: { keyId: entry.keyId, team: entry.team } };
}
