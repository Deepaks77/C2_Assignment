// The three operations behind the MCP tools:
//   searchKnowledge, getDocumentSection, listSources
// Each one gets `user` = { keyId, team }, which came from the API key.
// None of them accepts a team from the question or the request.
import { config } from '../config.js';
import { findChunk, chunksForTeam, latestDocuments } from '../retrieval/store.js';
import { canSee } from '../retrieval/access.js';
import { hybridSearch } from '../retrieval/search.js';

// ONE reply for "does not exist", "not allowed" and "nothing relevant".
// So nobody can find out that a restricted document exists.
export const NOT_FOUND = {
  status: 'not_found',
  message: 'No matching content was found in the documents available to you.',
};

// The fields of a chunk that we send back (no embedding numbers etc.)
function sectionInfo(chunk) {
  return {
    chunk_id: chunk.chunk_id,
    doc_id: chunk.doc_id,
    title: chunk.title,
    section_id: chunk.section_id,
    section_title: chunk.section_title,
    chapter_title: chunk.chapter_title,
    version: chunk.version,
    date: chunk.date,
    text: chunk.text,
  };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Tool 1: search_knowledge
export async function searchKnowledge(user, query, topK = 5) {
  if (!query || !query.trim()) return NOT_FOUND;
  const results = await hybridSearch(user.team, query.trim(), { topK: Math.min(topK || 5, 10) });
  if (results.length === 0) return NOT_FOUND;
  return {
    status: 'ok',
    results: results.map((r) => ({ ...sectionInfo(r.chunk), score: Math.round(r.score * 100) / 100 })),
  };
}

// Tool 2: get_document_section
export async function getDocumentSection(user, docId, sectionId) {
  const start = Date.now();

  const chunk = findChunk(`${docId}#${sectionId}`);
  let result = NOT_FOUND; // missing OR not allowed -> the same reply
  if (chunk && canSee(user.team, chunk.team)) {
    result = { status: 'ok', section: sectionInfo(chunk) };
  }

  // Always take at least 40 ms, so the time does not give away the difference.
  const timeTaken = Date.now() - start;
  if (timeTaken < config.notFoundDelayMs) await wait(config.notFoundDelayMs - timeTaken);

  return result;
}

// Tool 3: list_sources
export async function listSources(user) {
  const visibleDocs = latestDocuments().filter((doc) => canSee(user.team, doc.team));
  const visibleChunks = chunksForTeam(user.team);

  const sources = visibleDocs.map((doc) => {
    const sections = visibleChunks
      .filter((chunk) => chunk.doc_id === doc.doc_id)
      .map((chunk) => ({ section_id: chunk.section_id, section_title: chunk.section_title }));
    return {
      doc_id: doc.doc_id,
      title: doc.title,
      team: doc.team,
      version: doc.version,
      date: doc.date,
      section_count: sections.length,
      sections: sections,
    };
  });
  return { status: 'ok', sources };
}
