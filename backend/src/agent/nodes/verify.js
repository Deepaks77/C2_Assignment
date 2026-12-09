// Node 6: verify (plain code, no Claude)
// Every citation must be a section we really gave to Claude.
// If there is no valid citation, we do not answer (we go to refuse).
export function verifyNode(state) {
  const draft = state.draft;
  const givenIds = state.relevantDocs.map((d) => d.chunk_id);
  const validIds = draft.citations.filter((id) => givenIds.includes(id));
  const uniqueIds = [...new Set(validIds)];

  if (!draft.answerable || !draft.answer.trim() || uniqueIds.length === 0) {
    return { status: 'no_answer', path: ['verify'] };
  }

  const citations = uniqueIds.map((id) => {
    const doc = state.relevantDocs.find((d) => d.chunk_id === id);
    return { doc_id: doc.doc_id, title: doc.title, section_id: doc.section_id, section_title: doc.section_title };
  });
  return { status: 'answered', answer: draft.answer.trim(), citations, path: ['verify'] };
}
