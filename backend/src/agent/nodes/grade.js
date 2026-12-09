// Node 3: grade
// Claude checks which found sections really answer the question, and if that is enough.
import { z } from 'zod';
import { config } from '../../config.js';
import { askClaudeForJson } from '../llm.js';
import { GRADE_SYSTEM, sectionsBlock } from '../prompts.js';

const GradeAnswer = z.object({
  relevant_ids: z.array(z.string()),
  sufficient: z.boolean(),
});

export async function gradeNode(state) {
  // Nothing found -> nothing to grade (saves a Claude call)
  if (state.docs.length === 0) return { relevantDocs: [], sufficient: false, path: ['grade'] };

  const result = await askClaudeForJson({
    model: config.modelFast,
    system: GRADE_SYSTEM,
    prompt: `<question>${state.question}</question>\n\n${sectionsBlock(state.docs)}`,
    schema: GradeAnswer,
  });
  if (!result) return { relevantDocs: [], sufficient: false, path: ['grade'] };

  const relevantDocs = state.docs.filter((d) => result.relevant_ids.includes(d.chunk_id));
  return { relevantDocs, sufficient: result.sufficient && relevantDocs.length > 0, path: ['grade'] };
}
