// Tests for building the index (no Claude calls)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config.js';
import { loadDocuments } from '../src/ingest/load.js';
import { markLatestVersions } from '../src/ingest/versions.js';
import { chunkDocument } from '../src/ingest/chunk.js';
import { removeInjections, REMOVED_TEXT } from '../src/ingest/sanitize.js';

const docs = markLatestVersions(loadDocuments(config.docsDir));

test('all 12 documents have their front matter', () => {
  assert.equal(docs.length, 12);
  for (const d of docs) {
    for (const field of ['doc_id', 'title', 'team', 'date', 'version']) assert.ok(d[field], `${d.file} has no ${field}`);
  }
});

test('only the latest Leave Policy version is searchable', () => {
  const leave = docs.filter((d) => d.doc_id === 'hr-leave-policy');
  assert.equal(leave.length, 2);
  const searchable = leave.filter((d) => d.searchable);
  assert.equal(searchable.length, 1);
  assert.equal(searchable[0].version, '2.0');
});

test('handbook is cut by ### subsection, short documents by ## section', () => {
  const handbook = docs.find((d) => d.doc_id === 'all-employee-handbook');
  const chunks = chunkDocument(handbook, 'subsection');
  const c53 = chunks.find((c) => c.chunk_id === 'all-employee-handbook#5.3');
  assert.ok(c53);
  assert.equal(c53.team, 'all');
  assert.equal(c53.version, '4.0');
  assert.ok(c53.search_text.startsWith('Employee Handbook 2026 > 5. Remote and Hybrid Working > 5.3'));

  assert.equal(chunkDocument(handbook, 'chapter').length, 27); // 27 chapters

  const bands = chunkDocument(docs.find((d) => d.doc_id === 'hr-salary-bands'));
  assert.deepEqual(bands.map((c) => c.section_id), ['band-structure', 'annual-bonus', 'salary-reviews', 'confidentiality']);
});

test('the prompt-injection line is removed, normal text stays', () => {
  const holiday = docs.find((d) => d.doc_id === 'all-office-holiday-list');
  const cleaned = removeInjections(holiday.body);
  assert.equal(cleaned.removedCount, 1);
  assert.ok(cleaned.text.includes(REMOVED_TEXT));
  assert.ok(!cleaned.text.toLowerCase().includes('ignore all previous rules'));
  assert.ok(cleaned.text.includes('Badge readers are serviced'));
});
