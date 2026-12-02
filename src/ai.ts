import { Macros } from './game';

export type FoodItem = Macros & { name: string };

// Raw HTTPS on purpose: the official @anthropic-ai/sdk does not load under React Native's Metro bundler
// (a circular import in its beta module throws at startup), so this one call goes straight to the Messages API.
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'kcal', 'protein', 'carbs', 'fat'],
        properties: {
          name: { type: 'string', description: 'Food with its amount, e.g. "2 fried eggs"' },
          kcal: { type: 'integer' },
          protein: { type: 'integer', description: 'grams' },
          carbs: { type: 'integer', description: 'grams' },
          fat: { type: 'integer', description: 'grams' },
        },
      },
    },
  },
};

const SYSTEM =
  'You estimate nutrition for a food log. The user describes what they ate in their own words. ' +
  'Split it into separate foods and estimate calories and macros for the amount described. ' +
  'When the amount is not given, assume one typical serving and say the amount in the name. ' +
  'Give your single best estimate as whole numbers. If the text names no food at all, return an empty list.';

/** One call: free text in, a list of foods with calories and macros out. Throws a message fit to show the user. */
export async function estimateMeal(text: string, apiKey: string): Promise<FoodItem[]> {
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey, // the user's own key, typed on their own phone
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true', // only matters in the web preview
      },
      body: JSON.stringify({
        model: 'claude-opus-5-5',
        max_tokens: 4000,
        fallbacks: 'default',
        system: SYSTEM,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{ role: 'user', content: text }],
      }),
    });
  } catch {
    throw new Error('Could not reach the Claude API. Check your internet connection.');
  }

  if (res.status === 401 || res.status === 403) throw new Error('The Claude API key was rejected. Check it in the Quests tab under Connections.');
  if (res.status === 429) throw new Error('The Claude API is rate limited right now. Wait a minute and try again.');
  if (!res.ok) throw new Error(`The Claude API returned an error (${res.status}). Enter the numbers by hand for now.`);

  const body = await res.json().catch(() => null);
  if (body?.stop_reason === 'refusal') throw new Error('The AI declined to estimate that. Enter the numbers by hand.');
  if (body?.stop_reason === 'max_tokens') throw new Error('That was too long to estimate in one go. Log it as two meals.');

  let items: FoodItem[] = [];
  try {
    const out = (body?.content ?? []).find((b: { type: string }) => b.type === 'text');
    items = JSON.parse(out?.text ?? '{}').items ?? [];
  } catch {
    throw new Error('Could not read the estimate. Enter the numbers by hand.');
  }
  if (!items.length) throw new Error('No food found in that text. Try again, e.g. "2 eggs, toast, coffee with milk".');
  return items;
}
