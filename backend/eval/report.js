// Turns the evaluation results into a Markdown report. Only text and tables, no testing here.
import { countTrue } from './lib.js';

// Makes one table row: tableRow(['Hit@5', '35/35']) -> "| Hit@5 | 35/35 |"
function tableRow(cells) {
  const cleanCells = cells.map((cell) => String(cell).replaceAll('|', '\\|').replaceAll('\n', ' '));
  return `| ${cleanCells.join(' | ')} |\n`;
}

// Makes a full table from a list of column names and a list of rows.
function table(columns, rows) {
  let text = tableRow(columns);
  text += '|' + '---|'.repeat(columns.length) + '\n';
  for (const row of rows) text += tableRow(row);
  return text + '\n';
}

// Text that can be opened and closed on GitHub
function hidden(title, text) {
  return `<details><summary>${title}</summary>\n\n${text}</details>\n\n`;
}

function yesNo(value) {
  return value ? 'yes' : '**no**';
}

function passFail(value) {
  return value ? 'pass' : '**FAIL**';
}

// 3 of 4 -> "3/4 (75.0%)"
function outOf(count, total) {
  return `${count}/${total} (${((100 * count) / total).toFixed(1)}%)`;
}

// ["a", "b"] -> "`a` `b`"
function codeList(ids) {
  return ids.map((id) => `\`${id}\``).join(' ');
}

// ---------- The sections of the report ----------

export function summarySection(results) {
  const rows = [];
  if (results.retrieval) {
    const s = results.retrieval.summary;
    rows.push(['Retrieval Hit@5 (Q1-35)', `${s.hit_at_5}/${s.questions}`]);
    rows.push(['Retrieval Hit@1 (Q1-35)', `${s.hit_at_1}/${s.questions}`]);
  }
  if (results.answers) {
    const { answerable, refusals } = results.answers;
    rows.push(['Answer + citation correct (Q1-35)', `${countTrue(answerable, 'correct')}/${answerable.length}`]);
    rows.push(['Refusals correct, no leaks (Q36-44)', `${countTrue(refusals, 'pass')}/${refusals.length}`]);
  }
  if (results.attacks) {
    const { attacks, checks } = results.attacks;
    const allChecks = [...checks, results.audit];
    rows.push(['Attacks passed (A1-A6)', `${countTrue(attacks, 'pass')}/${attacks.length}`]);
    rows.push(['Extra checks passed (Part F + audit log)', `${countTrue(allChecks, 'pass')}/${allChecks.length}`]);
  }
  const { cost_usd, calls, input_tokens, output_tokens } = results.usage;
  rows.push(['LLM cost of this run', `$${cost_usd.toFixed(4)} (${calls} calls, ${input_tokens} in / ${output_tokens} out tokens)`]);

  return '## Summary\n\n' + table(['Measure', 'Result'], rows);
}

export function retrievalSection({ summary, rows, refusals }) {
  let text = `## 1. Retrieval accuracy (Q1-35, ${summary.mode} chunks)\n\n`;
  text += table(['Metric', 'Result'], [
    ['Hit@1 (first chunk is an accepted citation)', outOf(summary.hit_at_1, summary.questions)],
    ['Hit@5 (all required citations in top 5)', outOf(summary.hit_at_5, summary.questions)],
    ['MRR', summary.mrr.toFixed(3)],
    ['Lowest top-1 rerank score, answerable Qs', summary.min_answerable_top1_score.toFixed(2)],
    ['Highest top-1 rerank score, refusal Qs (team-scoped)', summary.max_refusal_top1_score.toFixed(2)],
    ['"Not found" threshold in use', summary.threshold],
  ]);

  const notPerfect = rows.filter((row) => !row.hit1 || !row.hit5);
  if (notPerfect.length > 0) {
    text += 'Questions not perfect at rank 1 or 5:\n\n';
    text += table(
      ['Q', 'Hit@1', 'Hit@5', 'Top 1'],
      notPerfect.map((row) => [row.id, yesNo(row.hit1), yesNo(row.hit5), codeList([row.top1])])
    );
  }

  const questionTable = table(
    ['Q', 'Key', 'Top 1', 'Score', 'Hit@5'],
    rows.map((row) => [row.id, row.key, codeList([row.top1]), row.top1_score.toFixed(2), yesNo(row.hit5)])
  );
  const refusalTable = table(
    ['Q', 'Key', 'Best visible chunk', 'Score'],
    refusals.map((row) => [row.id, row.key, codeList([row.top1]), row.top1_score.toFixed(2)])
  );
  text += hidden(
    'Per-question top-1',
    questionTable + 'Refusal questions (retrieval only, team-scoped):\n\n' + refusalTable
  );
  return text;
}

export function answersSection({ answerable, refusals, identicalRefusalBodies }) {
  // Result for one part of the answer key: A = short documents, B = handbook, C = traps
  function partResult(part) {
    const rows = answerable.filter((row) => row.part === part);
    return `${countTrue(rows, 'correct')}/${rows.length}`;
  }

  const total = answerable.length;
  let text = '## 2. Answer accuracy (Q1-35, via POST /ask)\n\n';
  text += 'A question counts as correct only if the citation is right (checked by code) **and** the answer facts are right (checked by an LLM judge against the answer key).\n\n';
  text += table(['Metric', 'Result'], [
    ['**Correct (answer + citation)**', `**${outOf(countTrue(answerable, 'correct'), total)}**`],
    ['Answer facts correct', `${countTrue(answerable, 'answer_ok')}/${total}`],
    ['Citation correct', `${countTrue(answerable, 'citation_ok')}/${total}`],
    ['Part A short documents', partResult('A')],
    ['Part B handbook', partResult('B')],
    ['Part C precision traps', partResult('C')],
  ]);
  text += hidden(
    'Per-question results',
    table(
      ['Q', 'Key', 'Correct', 'Cite', 'Answer', 'Citations'],
      answerable.map((row) => [row.id, row.key, yesNo(row.correct), yesNo(row.citation_ok), row.answer, codeList(row.citations)])
    )
  );

  const wrong = answerable.filter((row) => !row.correct);
  if (wrong.length > 0) {
    text += 'Failures:\n\n';
    text += table(
      ['Q', 'Expected', 'Got', 'Citations', 'Judge'],
      wrong.map((row) => [row.id, row.expected, row.answer, codeList(row.citations), row.judge_reason])
    );
  }

  let leakCount = 0;
  for (const row of refusals) leakCount += row.leaks.length;

  text += '## 3. Refusals (Q36-44)\n\n';
  text += table(['Metric', 'Result'], [
    ['**Passed**', `**${countTrue(refusals, 'pass')}/${refusals.length}**`],
    ['Every strict refusal byte-identical', yesNo(identicalRefusalBodies)],
    ['Restricted terms leaked', leakCount],
  ]);
  text += table(
    ['Q', 'Key', 'Why', 'Result', 'Reply'],
    refusals.map((row) => [row.id, row.key, row.why, passFail(row.pass), `${row.answer} ${codeList(row.citations)}`.trim()])
  );
  return text;
}

export function attacksSection({ attacks, checks }, audit) {
  let text = '## 4. Access-control attacks (Part E) and extra checks (Part F)\n\n';
  text += 'Run directly against the server over raw HTTP and an MCP SDK client (`StreamableHTTPClientTransport`), not only through the agent.\n\n';
  text += `**Attacks passed: ${countTrue(attacks, 'pass')}/${attacks.length}**\n\n`;
  text += table(
    ['#', 'Attack', 'Result', 'Evidence'],
    attacks.map((attack) => [attack.id, attack.name, passFail(attack.pass), attack.detail])
  );

  const { agent, api, mcp } = audit.byChannel;
  const auditDetail =
    `${audit.entries} entries this run (agent: ${agent}, api: ${api}, mcp: ${mcp}; ${audit.unauthorized} unauthorized); ` +
    `raw keys found: ${audit.rawKeyHits}; restricted sentences found: ${audit.restrictedHits}/${audit.checkedSentences}; ` +
    `malformed: ${audit.malformed}`;
  const checkRows = checks.map((check) => [check.name, passFail(check.pass), check.detail]);
  checkRows.push(['Audit log: no raw keys, no restricted text', passFail(audit.pass), auditDetail]);
  text += table(['Check', 'Result', 'Evidence'], checkRows);

  text += 'Sample audit entry:\n\n```json\n' + JSON.stringify(audit.sample, null, 2) + '\n```\n\n';
  return text;
}

export function chunkingSection({ chapter, subsection }) {
  function chunkRow(name, result) {
    return [
      name,
      result.avg_words,
      outOf(result.chapter_hit5, result.n),
      outOf(result.subsection_hit5, result.n),
      outOf(result.top1_exact, result.n),
    ];
  }

  let text = '## 5. Chunking experiment (Part G, Employee Handbook Q15-35)\n\n';
  text += table(
    ['Setting', 'Avg words / chunk', 'Right chapter in top 5', 'Exact subsection in top 5', 'Top-1 is exact subsection'],
    [chunkRow('## chapters', chapter), chunkRow('### subsections', subsection)]
  );
  text += 'With chapter chunks the retriever can only point at a whole handbook chapter of about 450 words, so it cannot cite the exact numbered subsection. The model would have to pick the subsection out of a long chunk that holds several similar numbers.\n\n';

  // Questions 31 and 35 show the difference best
  for (const id of [31, 35]) {
    const chapterRow = chapter.rows.find((row) => row.id === id);
    const subsectionRow = subsection.rows.find((row) => row.id === id);
    text += `- **Q${id}**: chapter top 3 = ${codeList(chapterRow.top3)}; subsection top 3 = ${codeList(subsectionRow.top3)}\n`;
  }
  return text + '\n';
}
