// Audit log: every call adds one line of JSON to logs/audit.log.
// We save: time, channel, tool, key id, team, query, outcome, which documents were returned.
// We never save: the real API key, the answer text, or any document text.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

export function writeAuditLog(info) {
  const entry = {
    ts: new Date().toISOString(),
    request_id: info.requestId || null,
    channel: info.channel, // api | mcp | agent
    tool: info.tool, // ask | search_knowledge | get_document_section | list_sources | ...
    key_id: info.keyId || 'unknown', // a label like "key-hr", not the key itself
    team: info.team || null,
    query: info.query || null,
    outcome: info.outcome, // answered | no_answer | ok | not_found | unauthorized | error
    doc_ids_returned: info.docIds || [],
    latency_ms: info.latencyMs ?? null,
  };
  if (info.reason) entry.reason = info.reason;
  if (info.graphPath) entry.graph_path = info.graphPath; // which agent steps ran

  fs.mkdirSync(config.logDir, { recursive: true });
  fs.appendFileSync(path.join(config.logDir, 'audit.log'), JSON.stringify(entry) + '\n');
}
