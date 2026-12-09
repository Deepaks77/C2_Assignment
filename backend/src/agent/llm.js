// Talks to Claude using the official Anthropic SDK.
// We always ask Claude for JSON in a fixed shape (a zod schema), so the code can read the answer safely.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

// Price in USD per 1 million tokens: [input, output]. Only used to show the cost.
const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20],
};

// Running total of tokens and cost (the eval report prints it)
export const usageTotals = { calls: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0 };

function addUsage(model, usage) {
  const [inputPrice, outputPrice] = PRICES[model] || [0, 0];
  usageTotals.calls += 1;
  usageTotals.input_tokens += usage.input_tokens;
  usageTotals.output_tokens += usage.output_tokens;
  usageTotals.cost_usd += (usage.input_tokens * inputPrice + usage.output_tokens * outputPrice) / 1_000_000;
}

// Sends one request to Claude and returns the JSON object it wrote.
// Returns null if Claude refused or the reply could not be read.
// The node that called us then treats it as "no answer".
export async function askClaudeForJson({ model, system, prompt, schema, effort = 'low' }) {
  const response = await client.messages.parse({
    model: model,
    max_tokens: 8000,
    system: system,
    messages: [{ role: 'user', content: prompt }],
    output_config: {
      format: zodOutputFormat(schema), // the JSON shape we want back
      effort: effort, // "low" = think less, cheaper and faster
    },
  });
  addUsage(model, response.usage);

  if (response.stop_reason === 'refusal') return null;
  return response.parsed_output || null;
}
