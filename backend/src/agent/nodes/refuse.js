// Node 7: refuse
// The one standard reply. It is exactly the same for "not in any document" and "restricted",
// so a user cannot tell if a hidden document exists.
import { IDK } from '../prompts.js';

export function refuseNode() {
  return { status: 'no_answer', answer: IDK, citations: [], path: ['refuse'] };
}
