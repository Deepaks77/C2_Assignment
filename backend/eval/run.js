// Runs the evaluation and writes eval/report.md and eval/results.json
//   npm run eval                       runs everything (starts its own server)
//   npm run eval -- --only attacks     runs only some parts: retrieval,chunking,answers,attacks
//   BASE_URL=http://localhost:3000 npm run eval -- --only attacks    uses a running server (Docker)
import fs from 'node:fs';
import path from 'node:path';
import { config, BACKEND_DIR } from '../src/config.js';
import { createApp } from '../src/api/server.js';
import { usageTotals } from '../src/agent/llm.js';
import { assertKeys } from './lib.js';
import { evalRetrieval, evalChunking } from './retrieval.js';
import { evalAnswers } from './answers.js';
import { evalAttacks, evalAuditLog } from './attacks.js';
import { summarySection, retrievalSection, answersSection, attacksSection, chunkingSection } from './report.js';

assertKeys();

// 1. Which parts should run? All of them, or only the ones after "--only".
let parts = ['retrieval', 'chunking', 'answers', 'attacks'];
let fileEnding = '';
const onlyPosition = process.argv.indexOf('--only');
if (onlyPosition !== -1) {
  parts = process.argv[onlyPosition + 1].split(',');
  fileEnding = '.' + parts.join('-'); // e.g. report.attacks.md, so the full report is not overwritten
}

// 2. Remember how long the audit log is now, so we only check the new lines later.
const logFile = path.join(config.logDir, 'audit.log');
const logStart = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;

// 3. Use the running server from BASE_URL, or start our own on a free port.
let baseUrl = process.env.BASE_URL;
let server = null;
if (!baseUrl) {
  server = createApp().listen(0); // port 0 = any free port
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

// 4. Run the parts
console.log(`Evaluating: ${parts.join(', ')}`);
const results = {
  generated_at: new Date().toISOString(),
  config: {
    modelFast: config.modelFast,
    modelAnswer: config.modelAnswer,
    chunkMode: config.chunkMode,
    minScore: config.minScore,
  },
};
if (parts.includes('retrieval')) {
  console.log('- retrieval');
  results.retrieval = await evalRetrieval();
}
if (parts.includes('chunking')) {
  console.log('- chunking experiment');
  results.chunking = await evalChunking();
}
if (parts.includes('answers')) {
  console.log('- answers and refusals (calls Claude)');
  results.answers = await evalAnswers(baseUrl);
}
if (parts.includes('attacks')) {
  console.log('- attacks and extra checks');
  results.attacks = await evalAttacks(baseUrl);
  results.audit = evalAuditLog(logStart);
}
if (server) server.close();
results.usage = usageTotals;

// 5. Write the report
const summary = summarySection(results);
let report = '# Evaluation Report: Secure Knowledge Assistant\n\n';
report += `Generated ${results.generated_at}. Models: fast=\`${config.modelFast}\`, answer=\`${config.modelAnswer}\`. `;
report += `Chunk mode: \`${config.chunkMode}\`. Not-found threshold (reranker score): ${config.minScore}.\n\n`;
report += summary;
if (results.retrieval) report += retrievalSection(results.retrieval);
if (results.answers) report += answersSection(results.answers);
if (results.attacks) report += attacksSection(results.attacks, results.audit);
if (results.chunking) report += chunkingSection(results.chunking);

const evalFolder = path.join(BACKEND_DIR, 'eval');
fs.writeFileSync(path.join(evalFolder, `report${fileEnding}.md`), report);
fs.writeFileSync(path.join(evalFolder, `results${fileEnding}.json`), JSON.stringify(results, null, 2));
console.log(`\n${summary}Report: eval/report${fileEnding}.md`);
