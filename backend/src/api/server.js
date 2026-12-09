// The Express web server.
//   POST /ask                        -> the agent answers a question (main endpoint)
//   GET  /me                         -> which team is this key?
//   GET  /sources                    -> list of visible documents (used by the React UI)
//   GET  /sources/:docId/:sectionId  -> one section (used by the React UI)
//   POST /mcp                        -> the MCP server
//   GET  /health                     -> is the server running?
import express from 'express';
import { requireApiKey } from '../auth/middleware.js';
import { writeAuditLog } from '../audit/logger.js';
import { ask } from '../agent/graph.js';
import { listSources, getDocumentSection } from '../services/knowledge.js';
import { mcpRouter } from '../mcp/http.js';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '32kb' })); // read JSON request bodies

  // No key needed
  app.get('/health', (req, res) => res.json({ ok: true }));

  // MCP endpoint (has its own key check inside)
  app.use('/mcp', mcpRouter());

  // Everything below needs a valid API key
  app.use(requireApiKey('api'));

  // Writes one audit log line. `details` = { tool, query, outcome, docIds, graphPath }
  function logApiCall(req, details) {
    writeAuditLog({
      requestId: req.requestId,
      channel: 'api',
      keyId: req.user.keyId,
      team: req.user.team,
      latencyMs: Date.now() - req.startTime,
      ...details,
    });
  }

  app.post('/ask', async (req, res) => {
    let question = req.body.question;
    if (typeof question !== 'string') question = '';
    question = question.trim();

    if (!question || question.length > 1000) {
      logApiCall(req, { tool: 'ask', query: question, outcome: 'bad_request' });
      return res.status(400).json({ error: 'bad_request', message: 'Send {"question": "..."} (1-1000 characters).' });
    }

    try {
      // Note: we pass req.user (from the key). Anything else in the body, like "team", is ignored.
      const result = await ask({ ...req.user, requestId: req.requestId }, question);
      const citedIds = result.citations.map((c) => `${c.doc_id}#${c.section_id}`);
      logApiCall(req, {
        tool: 'ask',
        query: question,
        outcome: result.status,
        docIds: citedIds,
        graphPath: result.path,
      });
      res.json({ status: result.status, answer: result.answer, citations: result.citations });
    } catch (error) {
      console.error('[ask] failed:', error);
      logApiCall(req, { tool: 'ask', query: question, outcome: 'error' });
      res.status(503).json({ error: 'unavailable', message: 'The assistant is not available right now. Please try again.' });
    }
  });

  app.get('/me', (req, res) => {
    logApiCall(req, { tool: 'me', outcome: 'ok' });
    res.json({ team: req.user.team, key_id: req.user.keyId });
  });

  app.get('/sources', async (req, res) => {
    const result = await listSources(req.user);
    const docIds = result.sources.map((source) => source.doc_id);
    logApiCall(req, { tool: 'list_sources', outcome: 'ok', docIds: docIds });
    res.json(result);
  });

  app.get('/sources/:docId/:sectionId', async (req, res) => {
    const { docId, sectionId } = req.params;
    const result = await getDocumentSection(req.user, docId, sectionId);
    const chunkId = `${docId}#${sectionId}`;

    if (result.status === 'ok') {
      logApiCall(req, { tool: 'get_document_section', query: chunkId, outcome: 'ok', docIds: [chunkId] });
      res.status(200).json(result);
    } else {
      logApiCall(req, { tool: 'get_document_section', query: chunkId, outcome: 'not_found' });
      res.status(404).json(result);
    }
  });

  // If something breaks, never show the error details to the caller
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'bad_request', message: 'Invalid JSON.' });
    }
    console.error('[server] error:', error);
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}
