// Reranker (a "cross-encoder" model, runs locally).
// It reads the question and a chunk TOGETHER and gives a score: higher = better match.
// It is slower than embeddings but much more precise, so we only use it on the top 20 candidates.
// Typical scores: good match above 2, unrelated text below 0.
import { AutoTokenizer, AutoModelForSequenceClassification, env } from '@huggingface/transformers';
import { config } from '../config.js';

env.cacheDir = config.modelCacheDir;
if (process.env.HF_OFFLINE === '1') env.allowRemoteModels = false;

let tokenizer = null;
let model = null;

async function loadModel() {
  if (!model) {
    tokenizer = await AutoTokenizer.from_pretrained(config.rerankModel);
    model = await AutoModelForSequenceClassification.from_pretrained(config.rerankModel, { dtype: 'fp32' });
  }
}

// Returns one score per passage, in the same order.
export async function rerankScores(question, passages) {
  if (passages.length === 0) return [];
  await loadModel();
  const questions = passages.map(() => question); // pair the question with every passage
  const inputs = tokenizer(questions, { text_pair: passages, padding: true, truncation: true, max_length: 512 });
  const output = await model(inputs);
  return output.logits.tolist().map((row) => row[0]);
}
