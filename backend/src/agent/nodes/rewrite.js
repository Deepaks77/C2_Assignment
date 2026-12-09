// Node 4: rewrite (runs at most once)
// The search found nothing useful, so Claude writes a better search question.
import { z } from 'zod';
import { config } from '../../config.js';
import { askClaudeForJson } from '../llm.js';
import { REWRITE_SYSTEM } from '../prompts.js';

const RewriteAnswer = z.object({ query: z.string() });

export async function rewriteNode(state) {
  const result = await askClaudeForJson({
    model: config.modelFast,
    system: REWRITE_SYSTEM,
    prompt: `<question>${state.question}</question>\n<previous_query>${state.query}</previous_query>`,
    schema: RewriteAnswer,
  });

  const newQuery = result ? result.query : state.query;
  return { query: newQuery, rewrites: state.rewrites + 1, path: ['rewrite'] };
}
