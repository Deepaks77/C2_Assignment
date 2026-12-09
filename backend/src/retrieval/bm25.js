// Keyword search with BM25 (the classic search-engine formula).
// Idea: a chunk scores high when it contains the question's words,
// especially rare words (like "assembly" or "stipend"), and the chunk is not very long.

// Small common words that do not help the search
const STOP_WORDS = (
  'a an and are as at be by can do does for from has have how i in is it its my of on or so that ' +
  'the their there this to was what when where which who will with within you your much many long soon often'
).split(' ');

const K1 = 1.2; // how much repeating a word helps
const B = 0.75; // how much long chunks are punished

// Turns a text into a list of useful words.
// "How long must passwords be?"            -> ["must", "password"]
// "Who must approve a 7,500 USD purchase?" -> ["must", "approve", "7500", "usd", "purchase"]
export function tokenize(text) {
  const words = text.toLowerCase().match(/[a-z0-9]+(?:[.,][0-9]+)*/g) || []; // words and numbers like 7,500
  const result = [];
  for (let word of words) {
    word = word.replaceAll(',', ''); // "7,500" -> "7500"
    if (word.length < 2 || STOP_WORDS.includes(word)) continue; // skip this word

    const isPlural = word.length > 4 && word.endsWith('s') && !word.endsWith('ss');
    if (isPlural) word = word.slice(0, -1); // "laptops" -> "laptop"
    result.push(word);
  }
  return result;
}

function countWord(words, wordToFind) {
  return words.filter((word) => word === wordToFind).length;
}

// Returns the best `topN` chunks as [{ chunk, score }].
// `chunks` is already filtered by team, so word statistics only come from visible documents.
export function bm25Search(chunks, query, topN = 30) {
  const queryWords = [...new Set(tokenize(query))]; // Set removes repeated words
  const wordsOfChunks = chunks.map((chunk) => tokenize(chunk.search_text));

  let totalWords = 0;
  for (const words of wordsOfChunks) totalWords += words.length;
  const averageLength = totalWords / chunks.length;

  // How much is each question word worth? Rare words are worth more (this is called IDF).
  const wordValue = {};
  for (const word of queryWords) {
    const chunksWithWord = wordsOfChunks.filter((words) => words.includes(word)).length;
    wordValue[word] = Math.log(1 + (chunks.length - chunksWithWord + 0.5) / (chunksWithWord + 0.5));
  }

  // Give every chunk a score
  const results = [];
  chunks.forEach((chunk, i) => {
    const words = wordsOfChunks[i];
    const lengthFactor = 1 - B + (B * words.length) / averageLength; // above 1 for long chunks
    let score = 0;
    for (const word of queryWords) {
      const count = countWord(words, word);
      score += wordValue[word] * ((count * (K1 + 1)) / (count + K1 * lengthFactor));
    }
    if (score > 0) results.push({ chunk: chunk, score: score });
  });

  results.sort((a, b) => b.score - a.score); // best first
  return results.slice(0, topN);
}
