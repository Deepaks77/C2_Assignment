// Node 5: generate
// Claude writes the answer, using ONLY the sections that passed the grade step,
// and lists which sections it used (citations).
import { z } from 'zod';
import { config } from '../../config.js';
import { askClaudeForJson } from '../llm.js';
import { GENERATE_SYSTEM, sectionsBlock } from '../prompts.js';

const FinalAnswer = z.object({
  answerable: z.boolean(), // false = the sections do not contain the answer
  answer: z.string(),
  citations: z.array(z.string()), // section ids, e.g. "hr-leave-policy#annual-leave"
});

export async function generateNode(state) {
  const result = await askClaudeForJson({
    model: config.modelAnswer,
    system: GENERATE_SYSTEM,
    prompt: `<question>${state.question}</question>\n\n${sectionsBlock(state.relevantDocs)}`,
    schema: FinalAnswer,
    effort: 'medium',
  });

  const draft = result || { answerable: false, answer: '', citations: [] };
  return { draft, path: ['generate'] };
}
