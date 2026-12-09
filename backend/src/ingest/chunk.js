// Cuts a document into chunks. One chunk = one section of the document.
// In our documents, "## " starts a chapter and "### " starts a subsection inside it.

// Makes a short id from a heading.
// "5.3 Working from Another Location" -> "5.3"
// "Annual Leave"                      -> "annual-leave"
function makeSectionId(heading) {
  const number = heading.match(/^[\d.]*\d/); // a number at the start, like 5 or 5.3
  if (number) return number[0];

  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-') // spaces and symbols become "-"
    .replace(/^-|-$/g, ''); // no "-" at the start or end
}

// Goes through the text line by line. A heading starts a new section,
// and every other line is added to the section we are in.
function splitIntoSections(text, mode) {
  const sections = [];
  let chapter = null; // the last "## " heading we saw

  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      chapter = line.replace('## ', '').trim();
      sections.push({ heading: chapter, chapter: null, text: '' });
    } else if (line.startsWith('### ') && mode === 'subsection') {
      const heading = line.replace('### ', '').trim();
      sections.push({ heading: heading, chapter: chapter, text: '' });
    } else if (sections.length > 0) {
      const currentSection = sections[sections.length - 1]; // the last one in the list
      currentSection.text += line + '\n';
    }
  }
  return sections;
}

// Turns one document into a list of chunks.
// mode "subsection" = small chunks (the normal one), "chapter" = big chunks (for our experiment)
export function chunkDocument(doc, mode = 'subsection') {
  const chunks = [];

  for (const section of splitIntoSections(doc.body, mode)) {
    const text = section.text.trim();
    if (text === '') continue; // a heading with no text under it

    // The path to this section, so a small chunk still shows where it belongs:
    // "Employee Handbook 2026 > 5. Remote and Hybrid Working > 5.3 Working from Another Location"
    let path = doc.title;
    if (section.chapter) path += ' > ' + section.chapter;
    path += ' > ' + section.heading;

    const sectionId = makeSectionId(section.heading);
    chunks.push({
      chunk_id: `${doc.doc_id}#${sectionId}`, // "hr-leave-policy#annual-leave"
      doc_id: doc.doc_id,
      title: doc.title,
      team: doc.team, // who can see this chunk
      date: doc.date,
      version: doc.version,
      section_id: sectionId,
      section_title: section.heading,
      chapter_title: section.chapter,
      text: text, // what we show and give to Claude
      search_text: path + '\n' + text, // what we search in
      word_count: text.split(/\s+/).length,
    });
  }
  return chunks;
}
