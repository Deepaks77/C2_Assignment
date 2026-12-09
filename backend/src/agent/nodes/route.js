// Node 1: route
// Is this a question about company documents? Also write a clean search query.
import { z } from 'zod';
import { config } from '../../config.js';
import { askClaudeForJson } from '../llm.js';
import { ROUTE_SYSTEM } from '../prompts.js';

const RouteAnswer = z.object({
  route: z.enum(['knowledge', 'off_topic']),
  search_query: z.string(),
});

export async function routeNode(state) {
  const result = await askClaudeForJson({
    model: config.modelFast,
    system: ROUTE_SYSTEM,
    prompt: `<question>${state.question}</question>`,
    schema: RouteAnswer,
  });

  if (!result) return { routeDecision: 'off_topic', path: ['route'] };
  return { routeDecision: result.route, query: result.search_query || state.question, path: ['route'] };
}
