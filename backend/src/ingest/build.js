// Builds the index: turns our 12 documents into one JSON file that is ready to search.
import fs from 'node:fs';
import { config, indexFile } from '../config.js';
import { loadDocuments } from './load.js';
import { markLatestVersions } from './versions.js';
import { removeInjections } from './sanitize.js';
import { chunkDocument } from './chunk.js';
import { embedTexts } from './embed.js';

export async function buildIndex(mode = config.chunkMode) {
  // Step 1: read all documents
  const docs = loadDocuments(config.docsDir);

  // Step 2: mark the newest version of each document (doc.searchable = true or false)
  markLatestVersions(docs);

  const chunks = [];
  for (const doc of docs) {
    if (!doc.searchable) {
      console.log(`  skip  ${doc.file} (old version ${doc.version})`);
      continue; // go to the next document
    }

    // Step 3: remove hidden text that tries to give orders to the AI
    const cleaned = removeInjections(doc.body);
    doc.body = cleaned.text;

    // Step 4: cut the document into chunks
    const docChunks = chunkDocument(doc, mode);
    chunks.push(...docChunks);
    console.log(`  index ${doc.file}: ${docChunks.length} chunks, ${cleaned.removedCount} hidden AI instructions removed`);
  }

  // Step 5: add an embedding (the meaning as numbers) to every chunk
  console.log(`Creating embeddings for ${chunks.length} chunks...`);
  const embeddings = await embedTexts(chunks.map((chunk) => chunk.search_text));
  chunks.forEach((chunk, i) => {
    chunk.embedding = embeddings[i];
  });

  // Step 6: save everything in one JSON file
  for (const doc of docs) delete doc.body; // the text is already in the chunks
  fs.mkdirSync(config.indexDir, { recursive: true }); // create the folder if it does not exist
  fs.writeFileSync(indexFile(mode), JSON.stringify({ docs: docs, chunks: chunks }));
  console.log(`Saved ${indexFile(mode)}`);
}
