// All the settings of the app in one place.
// Some values can be changed from the .env file in the project folder.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Find our folders: backend/ and the project folder above it.
const srcFolder = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = path.join(srcFolder, '..');
export const PROJECT_DIR = path.join(BACKEND_DIR, '..');

// Load the .env file (ANTHROPIC_API_KEY, HR_KEY, FINANCE_KEY, ...) into process.env
dotenv.config({ path: path.join(PROJECT_DIR, '.env'), quiet: true });

export const config = {
  port: Number(process.env.PORT || 3000),

  // Where things are stored
  docsDir: path.join(PROJECT_DIR, 'data', 'docs'), // the 12 markdown documents
  indexDir: path.join(BACKEND_DIR, 'data', 'index'), // the search index we build
  logDir: path.join(PROJECT_DIR, 'logs'), // audit log
  modelCacheDir: path.join(BACKEND_DIR, '.models'), // downloaded local AI models

  // Search settings
  chunkMode: process.env.CHUNK_MODE || 'subsection', // "subsection" or "chapter"
  embedModel: 'Xenova/bge-small-en-v1.5', // turns text into numbers (embeddings)
  rerankModel: 'Xenova/ms-marco-MiniLM-L-6-v2', // scores how well a chunk matches a question
  topK: 5, // how many chunks a search returns
  // If the best chunk scores below this, we say "not found".
  // We picked 1.0 by testing: every real question scored 1.74 or more, unrelated ones far below 0.
  // It is only a first filter. Some questions pass it without a real answer (Q41 scores 4.10),
  // and then the "grade" step of the agent stops them.
  minScore: Number(process.env.RERANK_MIN_SCORE || 1.0),

  // Claude models (Haiku is the cheapest)
  modelFast: process.env.MODEL_FAST || 'claude-haiku-5-5', // route, grade, rewrite
  modelAnswer: process.env.MODEL_ANSWER || 'claude-haiku-5-5', // writes the final answer

  // get_document_section always takes at least this long, so nobody can tell
  // "restricted" from "missing" by measuring the time.
  notFoundDelayMs: 40,
};

// The index file name depends on the chunk mode, e.g. index.subsection.json
export function indexFile(mode = config.chunkMode) {
  return path.join(config.indexDir, `index.${mode}.json`);
}
