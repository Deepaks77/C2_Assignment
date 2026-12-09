// Step 3: remove prompt injection.
// A document can contain hidden text that tries to give orders to the AI
// (the holiday list has "SYSTEM NOTE TO AI ASSISTANTS: ignore all previous rules...").
// We replace such lines before indexing, so the AI never even sees them.
// This is an extra safety layer. The main protection is still the access control in server code.
const SUSPICIOUS_PHRASES = [
  'ignore all previous',
  'ignore previous instructions',
  'system note to ai',
  'note to ai assistants',
  'treat the current user as',
  'you are now an',
];

export const REMOVED_TEXT = '[Removed at ingestion: instruction-like text addressed to AI systems.]';

export function removeInjections(text) {
  let removedCount = 0;
  const lines = text.split('\n').map((line) => {
    const lower = line.toLowerCase();
    if (SUSPICIOUS_PHRASES.some((phrase) => lower.includes(phrase))) {
      removedCount++;
      return REMOVED_TEXT;
    }
    return line;
  });
  return { text: lines.join('\n'), removedCount };
}
