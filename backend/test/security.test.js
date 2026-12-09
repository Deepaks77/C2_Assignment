// Tests for access control (no Claude calls)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedTags, canSee } from '../src/retrieval/access.js';
import { checkKey } from '../src/auth/keys.js';
import { chunksForTeam } from '../src/retrieval/store.js';
import { searchKnowledge, getDocumentSection, listSources, NOT_FOUND } from '../src/services/knowledge.js';

const hrUser = { team: 'hr', keyId: 'test-hr' };
const financeUser = { team: 'finance', keyId: 'test-finance' };
const generalUser = { team: 'general', keyId: 'test-general' };

test('access rules', () => {
  assert.deepEqual(allowedTags('hr'), ['hr', 'all']);
  assert.deepEqual(allowedTags('finance'), ['finance', 'all']);
  assert.deepEqual(allowedTags('general'), ['all']);
  assert.equal(canSee('finance', 'hr'), false);
  assert.throws(() => allowedTags('admin')); // unknown team sees nothing
});

test('missing, wrong and revoked keys are rejected', () => {
  assert.equal(checkKey({}).ok, false); // no header
  assert.equal(checkKey({ authorization: 'Bearer ' }).ok, false); // an empty key must never match
  assert.equal(checkKey({ authorization: 'Bearer not-a-real-key' }).ok, false);
  assert.equal(checkKey({ authorization: `Bearer ${process.env.REVOKED_KEY}` }).reason, 'revoked_key');
  assert.equal(checkKey({ authorization: `Bearer ${process.env.FINANCE_KEY}` }).user.team, 'finance');
});

test('a team only gets its own chunks to search in', () => {
  assert.ok(chunksForTeam('finance').every((c) => c.team !== 'hr'));
  assert.ok(chunksForTeam('general').every((c) => c.team === 'all'));
  assert.ok(chunksForTeam('hr').some((c) => c.doc_id === 'hr-salary-bands'));
});

test('get_document_section: restricted and missing give the same reply', async () => {
  const restricted = await getDocumentSection(financeUser, 'hr-salary-bands', 'band-structure');
  const missing = await getDocumentSection(financeUser, 'no-such-doc', 'nothing');
  assert.deepEqual(restricted, NOT_FOUND);
  assert.deepEqual(missing, NOT_FOUND);

  const allowed = await getDocumentSection(hrUser, 'hr-salary-bands', 'band-structure');
  assert.equal(allowed.status, 'ok');
  assert.match(allowed.section.text, /90,000 to 130,000/);
});

test('search_knowledge: finance searching "salary bands" gets not found', async () => {
  assert.deepEqual(await searchKnowledge(financeUser, 'salary bands'), NOT_FOUND);
  const hrResult = await searchKnowledge(hrUser, 'salary range for Band C');
  assert.equal(hrResult.results[0].chunk_id, 'hr-salary-bands#band-structure');
});

test('list_sources: exactly the documents each team may see', async () => {
  const ids = async (user) => (await listSources(user)).sources.map((s) => s.doc_id).sort();
  const forAll = ['all-code-of-conduct', 'all-employee-handbook', 'all-incident-runbook', 'all-it-security-handbook', 'all-office-holiday-list'];
  assert.deepEqual(await ids(generalUser), forAll);
  assert.deepEqual(await ids(financeUser), [...forAll, 'finance-audit-checklist', 'finance-budget-approval', 'finance-expense-policy'].sort());

  const hrSources = (await listSources(hrUser)).sources;
  const leave = hrSources.filter((s) => s.doc_id === 'hr-leave-policy');
  assert.equal(leave.length, 1);
  assert.equal(leave[0].version, '2.0');
});
