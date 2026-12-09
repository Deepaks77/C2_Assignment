// Small helper functions used by the evaluation files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/config.js'; // loads .env

const evalFolder = path.dirname(fileURLToPath(import.meta.url));

// The answer key: { answerable: [...], refusals: [...], leak_terms: { hr: [...], finance: [...] } }
export const testset = JSON.parse(fs.readFileSync(path.join(evalFolder, 'testset.json'), 'utf8'));

export const KEYS = {
  hr: process.env.HR_KEY,
  finance: process.env.FINANCE_KEY,
  general: process.env.GENERAL_KEY,
  revoked: process.env.REVOKED_KEY,
};

// Stops the evaluation if a test key is missing in .env
export function assertKeys() {
  for (const name of Object.keys(KEYS)) {
    if (!KEYS[name]) throw new Error(`Missing ${name.toUpperCase()}_KEY in .env (see .env.example).`);
  }
}

// ---------- Calling the server ----------

// Sends a request and returns the status code, the reply and the time it took.
async function sendRequest(url, options) {
  const start = performance.now();
  const res = await fetch(url, options);
  const text = await res.text();
  const ms = performance.now() - start;

  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // the reply was not JSON, so json stays null
  }
  return { status: res.status, text: text, json: json, ms: ms };
}

// The headers for a request. Without a key, there is no Authorization header.
function makeHeaders(key) {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  if (key) headers.authorization = `Bearer ${key}`;
  return headers;
}

export function postJson(url, body, key) {
  return sendRequest(url, { method: 'POST', headers: makeHeaders(key), body: JSON.stringify(body) });
}

export function getJson(url, key) {
  return sendRequest(url, { headers: makeHeaders(key) });
}

// ---------- Checking the replies ----------

// Words from restricted documents that this key must never see.
export function leakTermsFor(keyName) {
  const terms = testset.leak_terms;
  if (keyName === 'hr') return terms.finance;
  if (keyName === 'finance') return terms.hr;
  return [...terms.hr, ...terms.finance]; // general may see neither
}

// Returns the forbidden terms that appear in the text. An empty list means no leak.
export function findLeaks(text, terms) {
  const lowerText = text.toLowerCase();
  return terms.filter((term) => lowerText.includes(term.toLowerCase()));
}

// Some questions need several citations, and some accept more than one document.
// Example: groups = [[A, B], [C]] means "(A or B) and C".
export function citesAllGroups(ids, groups) {
  return groups.every((group) => group.some((id) => ids.includes(id)));
}

// ---------- Numbers ----------

// The middle value of a list of numbers
export function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// How many items of a list have this field set to true? countTrue(rows, 'pass')
export function countTrue(list, field) {
  return list.filter((item) => item[field]).length;
}
