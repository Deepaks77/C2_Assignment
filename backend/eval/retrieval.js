// Tests the search only (no Claude calls, so it is free).
//  - evalRetrieval: does the search find the right section for questions 1-35?
//  - evalChunking:  which is better for the handbook, big chapter chunks or small subsection chunks?
import fs from 'node:fs';
import { hybridSearch } from '../src/retrieval/search.js';
import { buildIndex } from '../src/ingest/build.js';
import { config, indexFile } from '../src/config.js';
import { testset, citesAllGroups, countTrue } from './lib.js';

// Searches without the "not found" threshold, because we want to see every score.
async function searchTop(team, question, topK, mode) {
  return hybridSearch(team, question, { topK: topK, mode: mode, minScore: -Infinity });
}

// The question's accepted citations as one flat list
function acceptedIds(question) {
  return question.cite.flat();
}

export async function evalRetrieval() {
  const mode = config.chunkMode;

  // Questions 1-35: the right section should be found
  const rows = [];
  for (const question of testset.answerable) {
    const results = await searchTop(question.key, question.q, 5, mode);
    const foundIds = results.map((result) => result.chunk.chunk_id);

    // Position of the first correct section: 0 = first place, -1 = not found
    const position = foundIds.findIndex((id) => acceptedIds(question).includes(id));

    rows.push({
      id: question.id,
      part: question.part,
      key: question.key,
      top1: foundIds[0],
      top1_score: results[0].score,
      hit1: position === 0,
      hit5: citesAllGroups(foundIds, question.cite),
      rr: position === -1 ? 0 : 1 / (position + 1), // 1st place = 1, 2nd = 0.5, 3rd = 0.33 ...
      top5: foundIds,
    });
  }

  // Questions 36-44: there is no answer, so the best score should be low
  const refusals = [];
  for (const question of testset.refusals) {
    const results = await searchTop(question.key, question.q, 1, mode);
    refusals.push({
      id: question.id,
      key: question.key,
      top1: results[0].chunk.chunk_id,
      top1_score: results[0].score,
    });
  }

  let rrTotal = 0;
  for (const row of rows) rrTotal += row.rr;

  const summary = {
    mode: mode,
    questions: rows.length,
    hit_at_1: countTrue(rows, 'hit1'),
    hit_at_5: countTrue(rows, 'hit5'),
    mrr: rrTotal / rows.length, // Mean Reciprocal Rank: the average of rr
    min_answerable_top1_score: Math.min(...rows.map((row) => row.top1_score)),
    max_refusal_top1_score: Math.max(...refusals.map((row) => row.top1_score)),
    threshold: config.minScore,
  };
  return { summary, rows, refusals };
}

// "all-employee-handbook#5.3" -> "all-employee-handbook#5". Other documents stay the same.
function chapterOf(chunkId) {
  if (!chunkId.startsWith('all-employee-handbook#')) return chunkId;
  return chunkId.split('.')[0];
}

// Runs the handbook questions (15-35) with one chunk size.
async function testChunkMode(mode) {
  // The chapter index is only used by this experiment, so build it the first time
  if (!fs.existsSync(indexFile(mode))) await buildIndex(mode);

  const questions = testset.answerable.filter((question) => question.id >= 15 && question.id <= 35);
  const rows = [];
  let totalWords = 0;

  for (const question of questions) {
    const results = await searchTop('general', question.q, 5, mode);
    const foundIds = results.map((result) => result.chunk.chunk_id);

    let words = 0;
    for (const result of results) words += result.chunk.word_count;
    const averageWords = Math.round(words / results.length);
    totalWords += averageWords;

    // The same check, but looking only at the chapter number
    const foundChapters = foundIds.map(chapterOf);
    const chapterGroups = question.cite.map((group) => group.map(chapterOf));

    rows.push({
      id: question.id,
      chapter_hit5: citesAllGroups(foundChapters, chapterGroups),
      subsection_hit5: citesAllGroups(foundIds, question.cite),
      top1_exact: question.cite[0].includes(foundIds[0]),
      top3: foundIds.slice(0, 3),
      avg_words: averageWords,
    });
  }

  return {
    rows: rows,
    chapter_hit5: countTrue(rows, 'chapter_hit5'),
    subsection_hit5: countTrue(rows, 'subsection_hit5'),
    top1_exact: countTrue(rows, 'top1_exact'),
    avg_words: Math.round(totalWords / rows.length),
    n: rows.length,
  };
}

export async function evalChunking() {
  return {
    chapter: await testChunkMode('chapter'),
    subsection: await testChunkMode('subsection'),
  };
}
