// The panel that opens when you click a source. It shows the text of that section.
import { useEffect, useState } from 'react';
import { getSection } from '../api.js';

export default function SectionDrawer({ apiKey, docId, sectionId, onClose }) {
  const [section, setSection] = useState(null);
  const [message, setMessage] = useState('Loading…');

  useEffect(() => {
    async function loadSection() {
      setSection(null);
      setMessage('Loading…');
      try {
        const result = await getSection(apiKey, docId, sectionId);
        if (result.status === 'ok') setSection(result.section);
        else setMessage(result.message); // "not found"
      } catch (error) {
        setMessage(error.message);
      }
    }
    loadSection();
  }, [apiKey, docId, sectionId]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      {/* stopPropagation: a click inside the panel must not close it */}
      <div className="drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Cited section">
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        {!section && <p className="muted">{message}</p>}
        {section && (
          <>
            <div className="muted small">{section.title} · v{section.version} · {section.date}</div>
            {section.chapter_title && <div className="muted small">{section.chapter_title}</div>}
            <h3>{section.section_title}</h3>
            <pre className="section-text">{section.text}</pre>
            <div className="muted small mono">{section.chunk_id}</div>
          </>
        )}
      </div>
    </div>
  );
}
