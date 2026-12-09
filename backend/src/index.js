// The starting point of the backend: `npm start`
//  1. prepare the documents for search (only the first time)
//  2. start the web server
import fs from 'node:fs';
import { config, indexFile } from './config.js';
import { buildIndex } from './ingest/build.js';
import { createApp } from './api/server.js';

// 1. The index is a JSON file with all our chunks. If it does not exist yet, create it.
const indexExists = fs.existsSync(indexFile());
if (!indexExists) {
  console.log('No index found, building it now...');
  await buildIndex();
}

// Without this key, POST /ask cannot call Claude
if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('WARNING: ANTHROPIC_API_KEY is missing in .env, so POST /ask will fail.');
}

// 2. Start the web server
const app = createApp();
app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
});
