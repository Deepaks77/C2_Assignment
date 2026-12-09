// The full search, in 6 steps:
//  1. keep only the chunks this team may see
//  2. keyword search (BM25)                 -> top 30
//  3. meaning search (embeddings)           -> top 30
//  4. combine both lists (RRF)              -> top 20
//  5. rerank the 20 with the cross-encoder
//  6. drop weak matches (below minScore) and return the top 5
import { config } from '../config.js';
import { chunksForTeam } from './store.js';
import { bm25Search } from './bm25.js';
import { embedQuery, cosine } from '../ingest/embed.js';
import { rerankScores } from './rerank.js';

// Sorts a list so that the highest score comes first.
function sortByScore(list) {
  return list.sort((a, b) => b.score - a.score);
}

// Step 3: compare the meaning of the question with the meaning of every chunk.
async function meaningSearch(chunks, question) {
  const questionVector = await embedQuery(question);
  const results = chunks.map((chunk) => {
    return { chunk: chunk, score: cosine(questionVector, chunk.embedding) };
  });
  return sortByScore(results).slice(0, 30);
}

// Step 4: Reciprocal Rank Fusion (RRF).
// A chunk gets 1 / (60 + position) points from each list it appears in.
// So a chunk that is high in BOTH lists ends up on top.
function combineLists(keywordResults, meaningResults) {
  const combined = {}; // chunk_id -> { chunk, score }

  for (const list of [keywordResults, meaningResults]) {
    list.forEach((result, index) => {
      const id = result.chunk.chunk_id;
      const position = index + 1; // 1 = first place
      if (!combined[id]) combined[id] = { chunk: result.chunk, score: 0 };
      combined[id].score += 1 / (60 + position);
    });
  }

  return sortByScore(Object.values(combined)).slice(0, 20);
}

// Step 5: the reranker reads the question and each chunk together and gives a better score.
async function rerank(question, candidates) {
  const texts = candidates.map((candidate) => candidate.chunk.search_text);
  const scores = await rerankScores(question, texts);
  const results = candidates.map((candidate, i) => {
    return { chunk: candidate.chunk, score: scores[i] };
  });
  return sortByScore(results);
}

// Returns the best chunks as [{ chunk, score }]. An empty list means "nothing found".
export async function hybridSearch(team, question, options = {}) {
  const mode = options.mode || config.chunkMode;
  const topK = options.topK || config.topK;
  const minScore = options.minScore ?? config.minScore;

  const chunks = chunksForTeam(team, mode); // step 1: access control comes first
  const keywordResults = bm25Search(chunks, question, 30); // step 2
  const meaningResults = await meaningSearch(chunks, question); // step 3
  const candidates = combineLists(keywordResults, meaningResults); // step 4
  const ranked = await rerank(question, candidates); // step 5

  return ranked.filter((result) => result.score >= minScore).slice(0, topK); // step 6
}
