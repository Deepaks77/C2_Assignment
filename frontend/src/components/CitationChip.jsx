// One clickable source under an answer.
export default function CitationChip({ citation, onClick }) {
  return (
    <button className="chip cite" onClick={onClick} title={`${citation.doc_id}#${citation.section_id}`}>
      {citation.title} · {citation.section_title}
    </button>
  );
}
