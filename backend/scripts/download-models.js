// Pre-downloads the local embedding + reranker models into MODEL_CACHE_DIR (used by the Docker build,
// so the container runs fully offline).
import { embedQuery } from '../src/ingest/embed.js';
import { rerankScores } from '../src/retrieval/rerank.js';
import { config } from '../src/config.js';

await embedQuery('warm up');
await rerankScores('warm up', ['warm up']);
console.log(`Models cached in ${config.modelCacheDir}: ${config.embedModel}, ${config.rerankModel}`);
