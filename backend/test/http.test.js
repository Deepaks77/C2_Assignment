// Tests for the HTTP server (no Claude calls)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/api/server.js';

let server;
let baseUrl;

before(async () => {
  server = createApp().listen(0); // port 0 = any free port
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function headersFor(key) {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  if (key) headers.authorization = `Bearer ${key}`;
  return headers;
}

test('401 for missing, wrong and revoked keys on /ask and /mcp', async () => {
  for (const key of [null, 'wrong-key', process.env.REVOKED_KEY]) {
    const ask = await fetch(`${baseUrl}/ask`, { method: 'POST', headers: headersFor(key), body: '{"question":"hi"}' });
    assert.equal(ask.status, 401);
    const mcp = await fetch(`${baseUrl}/mcp`, { method: 'POST', headers: headersFor(key), body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
    assert.equal(mcp.status, 401);
  }
});

test('MCP has exactly three tools and none of them takes a team', async () => {
  const res = await fetch(`${baseUrl}/mcp`, { method: 'POST', headers: headersFor(process.env.GENERAL_KEY), body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
  const tools = (await res.json()).result.tools;
  assert.deepEqual(tools.map((t) => t.name).sort(), ['get_document_section', 'list_sources', 'search_knowledge']);
  for (const tool of tools) assert.ok(!JSON.stringify(tool.inputSchema).includes('team'));
});

test('POST /ask without a question gives 400', async () => {
  const res = await fetch(`${baseUrl}/ask`, { method: 'POST', headers: headersFor(process.env.GENERAL_KEY), body: '{}' });
  assert.equal(res.status, 400);
});
