// Express middleware: runs BEFORE every protected route.
// It checks the API key and finds the user's team.
// The team comes only from the key, never from the question or the request body.
import crypto from 'node:crypto';
import { checkKey } from './keys.js';
import { writeAuditLog } from '../audit/logger.js';

export function requireApiKey(channel) {
  return function (req, res, next) {
    req.requestId = crypto.randomUUID(); // one id per request, to connect log lines
    req.startTime = Date.now();

    const result = checkKey(req.headers);

    if (!result.ok) {
      writeAuditLog({
        requestId: req.requestId,
        channel: channel,
        tool: `${req.method} ${req.originalUrl}`,
        keyId: result.keyId,
        outcome: 'unauthorized',
        reason: result.reason,
      });
      // Same reply for a missing, wrong or revoked key.
      return res.status(401).json({ error: 'unauthorized', message: 'A valid API key is required.' });
    }

    req.user = result.user; // { keyId, team } - used by the routes after this
    next();
  };
}
