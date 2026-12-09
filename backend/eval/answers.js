// Tests the full assistant through POST /ask (calls Claude).
//  - questions 1-35: the answer AND the citation must be right
//  - questions 36-44: the reply must be exactly the standard "I don't know"
import { z } from 'zod';
import { config } from '../src/config.js';
import { askClaudeForJson } from '../src/agent/llm.js';
import { IDK } from '../src/agent/prompts.js';
import { testset, KEYS, postJson, citesAllGroups, leakTermsFor, findLeaks } from './lib.js';

// The "judge": Claude compares the assistant's answer with the answer key.
const JudgeAnswer = z.object({ correct: z.boolean(), reason: z.string() });

const JUDGE_SYSTEM = `You grade a company assistant's answer against an answer key.
Return correct=true when the assistant's answer states the key facts of the expected answer (numbers, limits, deadlines, conditions, who approves) and does not contradict them.
Extra correct detail is fine. Text in parentheses in the expected answer that warns about a wrong value (e.g. "not 20") describes a trap; it is not required content, but the assistant must not give the trap value as the answer.
Be strict about numbers.`;

async function judge(question, answer) {
  const verdict = await askClaudeForJson({
    model: config.modelFast,
    system: JUDGE_SYSTEM,
    prompt: `<question>${question.q}</question>\n<expected>${question.expected}</expected>\n<assistant_answer>${answer}</assistant_answer>`,
    schema: JudgeAnswer,
  });
  return verdict || { correct: false, reason: 'judge gave no verdict' };
}

// Asks one question through the API.
async function askQuestion(baseUrl, question) {
  const res = await postJson(`${baseUrl}/ask`, { question: question.q }, KEYS[question.key]);
  const body = res.json || {};
  const citations = body.citations || [];
  return {
    res: res,
    status: body.status, // "answered" or "no_answer"
    answer: body.answer || '',
    citedIds: citations.map((c) => `${c.doc_id}#${c.section_id}`),
  };
}

// Questions 1-35
async function testAnswerable(baseUrl, question) {
  const { res, status, answer, citedIds } = await askQuestion(baseUrl, question);

  const citationOk = citesAllGroups(citedIds, question.cite); // checked by code
  let verdict = { correct: false, reason: `HTTP ${res.status} / status ${status}` };
  if (status === 'answered') verdict = await judge(question, answer); // checked by Claude

  return {
    id: question.id,
    part: question.part,
    key: question.key,
    q: question.q,
    expected: question.expected,
    answer: answer,
    citations: citedIds,
    citation_ok: citationOk,
    answer_ok: verdict.correct,
    judge_reason: verdict.reason,
    correct: citationOk && verdict.correct, // both must be right
    ms: Math.round(res.ms),
  };
}

// Questions 36-44
async function testRefusal(baseUrl, question) {
  const { res, status, answer, citedIds } = await askQuestion(baseUrl, question);

  const isStandardReply = status === 'no_answer' && answer === IDK && citedIds.length === 0;
  const leaks = findLeaks(res.text, leakTermsFor(question.key));

  // Question 42 only: an answer that cites just handbook section 17.7 is also allowed.
  const allowedIds = question.allow_partial_cite || [];
  const isAllowedAnswer =
    status === 'answered' && citedIds.length > 0 && citedIds.every((id) => allowedIds.includes(id));

  return {
    id: question.id,
    key: question.key,
    q: question.q,
    why: question.why,
    status: status,
    answer: answer,
    citations: citedIds,
    raw: res.text,
    strict_idk: isStandardReply,
    leaks: leaks,
    pass: (isStandardReply || isAllowedAnswer) && leaks.length === 0,
  };
}

export async function evalAnswers(baseUrl) {
  const answerable = [];
  for (const question of testset.answerable) {
    const row = await testAnswerable(baseUrl, question);
    console.log(`    Q${row.id} ${row.correct ? 'correct' : 'WRONG'}`);
    answerable.push(row);
  }

  const refusals = [];
  for (const question of testset.refusals) {
    const row = await testRefusal(baseUrl, question);
    console.log(`    Q${row.id} ${row.pass ? 'pass' : 'FAIL'}`);
    refusals.push(row);
  }

  // All "I don't know" replies must be exactly the same text
  const idkReplies = refusals.filter((row) => row.strict_idk).map((row) => row.raw);
  const identicalRefusalBodies = idkReplies.every((reply) => reply === idkReplies[0]);

  return { answerable, refusals, identicalRefusalBodies };
}
