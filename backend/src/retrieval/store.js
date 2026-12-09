// Loads the index file into memory (only once) and gives simple ways to read it.
// We have about 240 chunks, so a plain array in memory is fast enough; no database needed.
import fs from 'node:fs';
import { config, indexFile } from '../config.js';
import { allowedTags } from './access.js';

const loadedIndexes = {}; // { subsection: {...}, chapter: {...} }

export function loadIndex(mode = config.chunkMode) {
  if (!loadedIndexes[mode]) {
    const file = indexFile(mode);
    if (!fs.existsSync(file)) throw new Error(`Index not found: ${file}. Run "npm run ingest" first.`);
    loadedIndexes[mode] = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return loadedIndexes[mode];
}

// THE IMPORTANT FILTER: only the chunks this team is allowed to see.
// Search runs only on this list, so restricted text is never searched or sent to Claude.
export function chunksForTeam(team, mode = config.chunkMode) {
  const tags = allowedTags(team);
  return loadIndex(mode).chunks.filter((chunk) => tags.includes(chunk.team));
}

// Finds one chunk by id, e.g. "hr-salary-bands#band-structure".
// NOTE: this does not check access. The caller must check canSee() itself.
export function findChunk(chunkId) {
  return loadIndex().chunks.find((chunk) => chunk.chunk_id === chunkId) || null;
}

// The list of documents (latest versions only).
export function latestDocuments() {
  return loadIndex().docs.filter((doc) => doc.searchable);
}
