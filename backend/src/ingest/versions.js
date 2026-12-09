// Step 2: handle old versions.
// Files with the same doc_id are versions of one document (Leave Policy v1 and v2).
// Only the highest version gets searchable = true. Old versions are not indexed.
export function markLatestVersions(docs) {
  for (const doc of docs) {
    const sameDocument = docs.filter((d) => d.doc_id === doc.doc_id);
    const highestVersion = Math.max(...sameDocument.map((d) => Number(d.version)));
    doc.searchable = Number(doc.version) === highestVersion;
  }
  return docs;
}
