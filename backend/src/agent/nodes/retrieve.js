// Node 2: retrieve
// Searches the documents. The user (and their team) comes from the API key,
// so Claude never chooses or sees a team.
import { searchKnowledge } from '../../services/knowledge.js';
import { writeAuditLog } from '../../audit/logger.js';

export async function retrieveNode(state, runConfig) {
  const user = runConfig.configurable.user; // passed in by ask() in graph.js

  // First time: search with the original question AND the router's query.
  // After a rewrite: search with the new query.
  let queries = [state.query];
  if (state.rewrites === 0) queries = [state.question, state.query];

  // Start with sections that were already found relevant before a rewrite
  const docs = [...state.relevantDocs];
  for (const query of queries) {
    const sections = await searchAndLog(user, query);
    for (const section of sections) {
      const alreadyHave = docs.some((d) => d.chunk_id === section.chunk_id);
      if (!alreadyHave) docs.push(section);
    }
  }

  return { docs: docs.slice(0, 8), path: ['retrieve'] };
}

// Does one search, writes it to the audit log, and returns the sections (empty list if nothing was found)
async function searchAndLog(user, query) {
  const startTime = Date.now();
  const result = await searchKnowledge(user, query);
  const sections = result.results || [];

  writeAuditLog({
    requestId: user.requestId,
    channel: 'agent',
    tool: 'search_knowledge',
    keyId: user.keyId,
    team: user.team,
    query: query,
    outcome: result.status,
    docIds: sections.map((section) => section.chunk_id),
    latencyMs: Date.now() - startTime,
  });
  return sections;
}
