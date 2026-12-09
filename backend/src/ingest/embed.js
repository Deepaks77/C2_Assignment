// Step 5: embeddings.
// An embedding is a list of 384 numbers that represents the MEANING of a text.
// Texts with similar meaning get similar numbers, even if they use different words.
// The model runs on our own computer (transformers.js), so it is free and needs no API key.
import { pipeline, env } from '@huggingface/transformers';
import { config } from '../config.js';

env.cacheDir = config.modelCacheDir; // where the downloaded model is saved
if (process.env.HF_OFFLINE === '1') env.allowRemoteModels = false; // in Docker: never download

// The bge model wants this sentence in front of questions (not in front of documents).
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

let embedder = null;

async function getEmbedder() {
  if (!embedder) {
    embedder = await pipeline('feature-extraction', config.embedModel, { dtype: 'fp32' });
  }
  return embedder;
}

// Turns a list of texts into a list of vectors (16 at a time).
export async function embedTexts(texts) {
  const model = await getEmbedder();
  const vectors = [];
  for (let i = 0; i < texts.length; i += 16) {
    const batch = texts.slice(i, i + 16);
    const output = await model(batch, { pooling: 'cls', normalize: true });
    vectors.push(...output.tolist());
  }
  return vectors;
}

export async function embedQuery(question) {
  const vectors = await embedTexts([QUERY_PREFIX + question]);
  return vectors[0];
}

// Cosine similarity: how close two meanings are (1 = same meaning, 0 = unrelated).
// Our vectors are normalized, so this is just multiply-and-add.
export function cosine(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
