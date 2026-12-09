// The list of documents this user can see. Click a document to see its sections.
import { useEffect, useState } from 'react';
import { getSources } from '../api.js';

export default function SourcesPanel({ apiKey, onOpenSection, onSignOut }) {
  const [sources, setSources] = useState(null); // null = still loading
  const [openDocId, setOpenDocId] = useState(null); // the document whose sections are shown

  useEffect(() => {
    async function loadSources() {
      try {
        const result = await getSources(apiKey);
        setSources(result.sources);
      } catch (error) {
        if (error.unauthorized) onSignOut();
        else setSources([]);
      }
    }
    loadSources();
  }, [apiKey]);

  // Open the clicked document, or close it if it was already open
  function toggleDocument(docId) {
    if (openDocId === docId) setOpenDocId(null);
    else setOpenDocId(docId);
  }

  return (
    <aside className="sources">
      <h3>Your sources</h3>
      <p className="muted small">Documents your team can access (latest versions only).</p>
      {!sources && <p className="muted">Loading…</p>}
      <ul>
        {sources && sources.map((source) => (
          <li key={source.doc_id}>
            <button className="source" onClick={() => toggleDocument(source.doc_id)}>
              <span className={`tag tag-${source.team}`}>{source.team}</span>
              <span className="title">{source.title}</span>
              <span className="meta">v{source.version} · {source.section_count}</span>
            </button>
            {openDocId === source.doc_id && (
              <ul className="sections">
                {source.sections.map((section) => (
                  <li key={section.section_id}>
                    <button className="link" onClick={() => onOpenSection(source.doc_id, section.section_id)}>
                      {section.section_title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
