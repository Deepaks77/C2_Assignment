// Step 1 of building the index: read all markdown files and their front matter.
// Front matter is the block at the top of each file between "---" lines:
//   title, doc_id, team, date, version, status
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export function loadDocuments(docsDir) {
  const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md')).sort();
  const docs = [];

  for (const file of files) {
    const fileText = fs.readFileSync(path.join(docsDir, file), 'utf8');
    const { data, content } = matter(fileText); // data = front matter, content = the rest

    // YAML reads "version: 2.0" as the number 2, so we turn it back into "2.0"
    let version = String(data.version);
    if (Number.isInteger(data.version)) version = data.version + '.0';

    // YAML reads "date: 2026-01-15" as a Date object, so we turn it into "2026-01-15"
    let date = String(data.date);
    if (data.date instanceof Date) date = data.date.toISOString().slice(0, 10);

    docs.push({
      file: file,
      doc_id: data.doc_id,
      title: data.title,
      team: data.team, // "hr", "finance" or "all"
      date: date,
      version: version,
      body: content,
    });
  }
  return docs;
}
