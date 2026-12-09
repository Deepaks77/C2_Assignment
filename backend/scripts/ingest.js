// Builds the index again, for example after a document changed.
//   npm run ingest             the normal index (small chunks)
//   npm run ingest -- --all    also the index with big chunks, for our chunking experiment
import { buildIndex } from '../src/ingest/build.js';

if (process.argv.includes('--all')) {
  await buildIndex('subsection');
  await buildIndex('chapter');
} else {
  await buildIndex();
}
