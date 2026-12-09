// The main component. It remembers the API key, the team and the list of questions and answers.
import { useEffect, useState } from 'react';
import { getMe, askQuestion } from './api.js';
import KeyLogin from './components/KeyLogin.jsx';
import AskBox from './components/AskBox.jsx';
import AnswerCard from './components/AnswerCard.jsx';
import SourcesPanel from './components/SourcesPanel.jsx';
import SectionDrawer from './components/SectionDrawer.jsx';

// The key is kept in the browser tab, so a page refresh does not sign you out
const STORAGE_NAME = 'ska.apiKey';

export default function App() {
  const [apiKey, setApiKey] = useState(sessionStorage.getItem(STORAGE_NAME) || '');
  const [team, setTeam] = useState(null);
  const [messages, setMessages] = useState([]); // [{ id, question, pending, answer, citations, error }]
  const [busy, setBusy] = useState(false); // true while we wait for an answer
  const [section, setSection] = useState(null); // the opened section: { docId, sectionId }

  function signOut() {
    sessionStorage.removeItem(STORAGE_NAME);
    setApiKey('');
    setTeam(null);
    setMessages([]);
    setSection(null);
  }

  async function signIn(key) {
    const me = await getMe(key); // throws an error if the key is wrong
    sessionStorage.setItem(STORAGE_NAME, key);
    setApiKey(key);
    setTeam(me.team);
  }

  // When the page opens: if a key was saved before, sign in again with it
  useEffect(() => {
    if (apiKey) signIn(apiKey).catch(signOut);
  }, []);

  // Changes one message in the list
  function updateMessage(id, changes) {
    setMessages((list) => list.map((message) => (message.id === id ? { ...message, ...changes } : message)));
  }

  async function ask(question) {
    const id = crypto.randomUUID();
    setMessages((list) => [...list, { id: id, question: question, pending: true }]);
    setBusy(true);
    try {
      const result = await askQuestion(apiKey, question); // { status, answer, citations }
      updateMessage(id, { ...result, pending: false });
    } catch (error) {
      if (error.unauthorized) signOut();
      else updateMessage(id, { error: error.message, pending: false });
    }
    setBusy(false);
  }

  function openSection(docId, sectionId) {
    setSection({ docId: docId, sectionId: sectionId });
  }

  // Not signed in yet: show the login page
  if (!team) return <KeyLogin onSignIn={signIn} />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>◆</span> Secure Knowledge Assistant
        </div>
        <div className="who">
          <span className={`team team-${team}`}>{team} team</span>
          <button className="link" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <main className="layout">
        <section className="chat">
          <div className="thread">
            {messages.length === 0 && (
              <div className="empty">
                <h2>Ask about company policies</h2>
                <p>Answers come only from documents your team can access, with the document and section cited.</p>
              </div>
            )}
            {messages.map((message) => (
              <AnswerCard key={message.id} message={message} onOpenSection={openSection} />
            ))}
          </div>
          <AskBox onAsk={ask} busy={busy} />
        </section>
        <SourcesPanel apiKey={apiKey} onOpenSection={openSection} onSignOut={signOut} />
      </main>

      {section && (
        <SectionDrawer
          apiKey={apiKey}
          docId={section.docId}
          sectionId={section.sectionId}
          onClose={() => setSection(null)}
        />
      )}
    </div>
  );
}
