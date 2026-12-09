// Makes the MCP server reachable over HTTP at POST /mcp.
// Order of work for every request:
//   1. requireApiKey checks the key (401 if missing, wrong or revoked)
//   2. we create an MCP server for this user
//   3. the MCP SDK reads the request (e.g. "call tool search_knowledge") and writes the reply
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireApiKey } from '../auth/middleware.js';
import { createMcpServer } from './server.js';

export function mcpRouter() {
  const router = express.Router();
  router.use(requireApiKey('mcp'));

  router.post('/', async (req, res) => {
    const server = createMcpServer({ ...req.user, requestId: req.requestId });
    // "stateless": no session, every request stands alone. JSON replies (easy to test with curl).
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });

    res.on('close', () => {
      transport.close();
      server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  // We only support POST
  router.get('/', (req, res) => res.status(405).json({ error: 'Method not allowed. Use POST.' }));
  router.delete('/', (req, res) => res.status(405).json({ error: 'Method not allowed. Use POST.' }));

  return router;
}
