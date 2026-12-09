// The box where you type a question, with some example questions above it.
import { useState } from 'react';

const EXAMPLES = [
  'What are the office hours?',
  'How many days of annual leave do employees get?',
  'What is the salary range for Band C?',
  'Who must approve a 7,500 USD purchase?',
  'What is the on-call allowance?',
];

export default function AskBox({ onAsk, busy }) {
  const [question, setQuestion] = useState('');

  function handleSubmit(event) {
    event.preventDefault(); // do not reload the page
    onAsk(question.trim());
    setQuestion('');
  }

  return (
    <div className="askbox">
      <div className="examples">
        {EXAMPLES.map((example) => (
          <button key={example} className="chip ghost" onClick={() => onAsk(example)} disabled={busy}>
            {example}
          </button>
        ))}
      </div>
      <form className="askrow" onSubmit={handleSubmit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a question about company policies…"
          maxLength={1000}
        />
        <button className="primary" disabled={busy || !question.trim()}>
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>
    </div>
  );
}
