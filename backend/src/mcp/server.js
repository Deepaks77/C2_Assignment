// The MCP server with our three tools.
// MCP (Model Context Protocol) is a standard way for AI apps to call tools.
// We create a NEW server for each caller and give it that caller's `user` ({ keyId, team }).
// So the tools always run with the caller's team. No tool has a "team" input.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { searchKnowledge, getDocumentSection, listSources } from '../services/knowledge.js';
import { writeAuditLog } from '../audit/logger.js';

// MCP tools must return { content: [...] }. We send the result as JSON text.
function toMcpResult(result) {
  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    structuredContent: result,
  };
}

// Which document/section ids are in a result (for the audit log)
function idsInResult(result) {
  if (result.results) return result.results.map((r) => r.chunk_id);
  if (result.section) return [result.section.chunk_id];
  if (result.sources) return result.sources.map((s) => s.doc_id);
  return [];
}

export function createMcpServer(user) {
  const server = new McpServer({ name: 'secure-knowledge-assistant', version: '1.0.0' });

  function logCall(tool, query, result, startTime) {
    writeAuditLog({
      requestId: user.requestId,
      channel: 'mcp',
      tool: tool,
      keyId: user.keyId,
      team: user.team,
      query: query,
      outcome: result.status === 'ok' ? 'ok' : 'not_found',
      docIds: idsInResult(result),
      latencyMs: Date.now() - startTime,
    });
  }

  // Tool 1
  server.registerTool(
    'search_knowledge',
    {
      title: 'Search company knowledge',
      description:
        'Search the company documents the caller is allowed to see. Returns the best matching sections with doc_id, section_id, title and text. Returns status "not_found" when nothing relevant is found.',
      inputSchema: {
        query: z.string().min(1).max(500).describe('The question or keywords'),
        top_k: z.number().int().min(1).max(10).optional().describe('How many sections to return (default 5)'),
      },
    },
    async ({ query, top_k }) => {
      const start = Date.now();
      const result = await searchKnowledge(user, query, top_k);
      logCall('search_knowledge', query, result, start);
      return toMcpResult(result);
    }
  );

  // Tool 2
  server.registerTool(
    'get_document_section',
    {
      title: 'Get a document section',
      description:
        'Get the full text of one section by doc_id and section_id. Returns status "not_found" if it does not exist or the caller may not see it.',
      inputSchema: {
        doc_id: z.string().min(1).max(200),
        section_id: z.string().min(1).max(200),
      },
    },
    async ({ doc_id, section_id }) => {
      const start = Date.now();
      const result = await getDocumentSection(user, doc_id, section_id);
      logCall('get_document_section', `${doc_id}#${section_id}`, result, start);
      return toMcpResult(result);
    }
  );

  // Tool 3
  server.registerTool(
    'list_sources',
    {
      title: 'List available sources',
      description: 'List the documents (latest versions only) the caller is allowed to see, with their sections.',
      inputSchema: {},
    },
    async () => {
      const start = Date.now();
      const result = await listSources(user);
      logCall('list_sources', null, result, start);
      return toMcpResult(result);
    }
  );

  return server;
}
