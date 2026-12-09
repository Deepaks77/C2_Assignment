// Shows one question with its answer and the clickable sources.
import CitationChip from './CitationChip.jsx';

export default function AnswerCard({ message, onOpenSection }) {
  const citations = message.citations || [];

  let reply;
  if (message.pending) {
    reply = (
      <div className="answer pending">
        <span className="dots"><i /><i /><i /></span> Searching your documents…
      </div>
    );
  } else if (message.error) {
    reply = <div className="answer error">{message.error}</div>;
  } else {
    reply = (
      <div className={message.status === 'no_answer' ? 'answer idk' : 'answer'}>
        <p>{message.answer}</p>
        {citations.length > 0 && (
          <div className="citations">
            <span className="label">Sources</span>
            {citations.map((citation) => (
              <CitationChip
                key={`${citation.doc_id}#${citation.section_id}`}
                citation={citation}
                onClick={() => onOpenSection(citation.doc_id, citation.section_id)}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="turn">
      <div className="question">{message.question}</div>
      {reply}
    </div>
  );
}
