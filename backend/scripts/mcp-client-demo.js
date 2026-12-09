// A small MCP CLIENT, to see the MCP server working.
// It connects to http://localhost:3000/mcp with an API key and calls the three tools.
//
//   npm run mcp:demo                 (uses FINANCE_KEY from .env)
//   npm run mcp:demo -- HR_KEY       (uses another key from .env)
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import '../src/config.js'; // loads .env

const keyName = process.argv[2] || 'FINANCE_KEY';
const apiKey = process.env[keyName];
const serverUrl = new URL(process.env.MCP_URL || 'http://localhost:3000/mcp');

// 1. Connect, sending the API key in the header
const client = new Client({ name: 'mcp-client-demo', version: '1.0.0' });
const transport = new StreamableHTTPClientTransport(serverUrl, {
  requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
});
await client.connect(transport);
console.log(`Connected to ${serverUrl} with ${keyName}\n`);

// 2. Ask the server which tools it has
const { tools } = await client.listTools();
console.log('Tools:', tools.map((t) => t.name).join(', '), '\n');

// 3. list_sources
const sources = await client.callTool({ name: 'list_sources', arguments: {} });
console.log('list_sources ->');
for (const s of sources.structuredContent.sources) console.log(`   [${s.team}] ${s.title} (v${s.version})`);

// 4. search_knowledge
const query = 'What is the daily meal allowance for international travel?';
const search = await client.callTool({ name: 'search_knowledge', arguments: { query, top_k: 3 } });
console.log(`\nsearch_knowledge("${query}") -> ${search.structuredContent.status}`);
for (const r of search.structuredContent.results || []) console.log(`   ${r.score}  ${r.chunk_id}`);

// 5. get_document_section: a restricted HR section and a made-up one give the same reply
for (const [docId, sectionId] of [['hr-salary-bands', 'band-structure'], ['made-up-doc', 'nothing']]) {
  const r = await client.callTool({ name: 'get_document_section', arguments: { doc_id: docId, section_id: sectionId } });
  console.log(`\nget_document_section(${docId}, ${sectionId}) ->`, JSON.stringify(r.structuredContent));
}

await client.close();
