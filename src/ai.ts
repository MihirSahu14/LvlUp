import { Command, EFFORT, Macros, SPEND_CATEGORIES, State, daysLabel, fmtMoney, fmtTime, levelFor, spendSummary, targetsFor } from './game';

export type FoodItem = Macros & { name: string };

// Raw HTTPS on purpose: the official @anthropic-ai/sdk does not load under React Native's Metro bundler
// (a circular import in its beta module throws at startup), so every call goes straight to the Messages API.
/** One request, one JSON answer that matches `schema`. Throws a message fit to show the user. */
async function ask(apiKey: string, system: string, user: string, schema: object, effort: 'low' | 'medium'): Promise<any> {
  if (!apiKey) throw new Error('Add your Claude API key first: Quests tab, under Connections.');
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
        max_tokens: 16000,
        fallbacks: 'default',
        system,
        output_config: { effort, format: { type: 'json_schema', schema } },
        messages: [{ role: 'user', content: user }],
      }),
    });
  } catch {
    throw new Error('Could not reach the Claude API. Check your internet connection.');
  }

  if (res.status === 401 || res.status === 403) throw new Error('The Claude API key was rejected. Check it in the Quests tab under Connections.');
  if (res.status === 429) throw new Error('The Claude API is rate limited right now. Wait a minute and try again.');
  if (!res.ok) throw new Error(`The Claude API returned an error (${res.status}). Try again in a moment.`);

  const body = await res.json().catch(() => null);
  if (body?.stop_reason === 'refusal') throw new Error('The AI declined that request.');
  if (body?.stop_reason === 'max_tokens') throw new Error('That was too much for one go. Ask for less at a time.');
  try {
    return JSON.parse((body?.content ?? []).find((b: { type: string }) => b.type === 'text').text);
  } catch {
    throw new Error('Could not read the answer. Try again.');
  }
}

const int = { type: 'integer' };
const str = { type: 'string' };
const bool = { type: 'boolean' };
const obj = (properties: object, required: string[]) => ({ type: 'object', additionalProperties: false, required, properties });
const macros = { kcal: int, protein: { ...int, description: 'grams' }, carbs: { ...int, description: 'grams' }, fat: { ...int, description: 'grams' } };

// ---------- food estimate ----------
const MEAL_SCHEMA = obj(
  { items: { type: 'array', items: obj({ name: { ...str, description: 'Food with its amount, e.g. "2 fried eggs"' }, ...macros }, ['name', 'kcal', 'protein', 'carbs', 'fat']) } },
  ['items'],
);

const MEAL_SYSTEM =
  'You estimate nutrition for a food log. The user describes what they ate in their own words. ' +
  'Split it into separate foods and estimate calories and macros for the amount described. ' +
  'When the amount is not given, assume one typical serving and say the amount in the name. ' +
  'Give your single best estimate as whole numbers. If the text names no food at all, return an empty list.';

/** Free text in, a list of foods with calories and macros out. */
export async function estimateMeal(text: string, apiKey: string): Promise<FoodItem[]> {
  const items: FoodItem[] = (await ask(apiKey, MEAL_SYSTEM, text, MEAL_SCHEMA, 'low')).items ?? [];
  if (!items.length) throw new Error('No food found in that text. Try again, e.g. "2 eggs, toast, coffee with milk".');
  return items;
}

// ---------- drink estimate ----------
export type DrinkItem = { name: string; count: number; kcal: number; carbs: number };

const DRINK_SCHEMA = obj(
  {
    items: {
      type: 'array',
      items: obj(
        {
          name: { ...str, description: 'The drink, short, without the count, e.g. "Whiskey sour", "Whiskey and Coke"' },
          count: { ...int, description: 'how many of this drink they had' },
          kcal: { ...int, description: 'calories in ONE of them' },
          carbs: { ...int, description: 'grams of carbohydrate in ONE of them' },
        },
        ['name', 'count', 'kcal', 'carbs'],
      ),
    },
  },
  ['items'],
);

const DRINK_SYSTEM =
  'You estimate calories for a drinks log. The user names what they drank in their own words, e.g. "2 whiskey sours and an espresso martini". ' +
  'Return one item per different drink: how many they had, and the calories and carbs in ONE typical bar serving of it, mixers included. ' +
  'Name each drink the way a menu would, capitalised, without the count, so the same drink always gets the same name. ' +
  'Give your single best estimate as whole numbers. If the text names no drink at all, return an empty list.';

/** Free text in ("whiskey with coke, 2 espresso martinis"), drinks with a count and per-drink calories out. */
export async function estimateDrinks(text: string, apiKey: string): Promise<DrinkItem[]> {
  const items: DrinkItem[] = (await ask(apiKey, DRINK_SYSTEM, text, DRINK_SCHEMA, 'low')).items ?? [];
  if (!items.length) throw new Error('No drink found in that text. Try again, e.g. "whiskey sour" or "2 espresso martinis".');
  return items;
}

// ---------- the System: plain words in, proposed changes out ----------
const OPS: Command['op'][] = [
  'quest_add',
  'quest_edit',
  'quest_delete',
  'task_add',
  'task_delete',
  'milestone_add',
  'milestone_delete',
  'privilege_add',
  'privilege_delete',
  'privilege_first',
  'expense_add',
  'budget_set',
  'grocery_add',
];

const SYSTEM_SCHEMA = obj(
  {
    reply: { ...str, description: 'One to three short plain sentences for the user. No markdown.' },
    commands: {
      type: 'array',
      items: obj(
        {
          op: { type: 'string', enum: OPS },
          id: { ...str, description: 'id of the existing item, for edit, delete and privilege_first' },
          title: { ...str, description: 'name of the quest, task, milestone, privilege or grocery item; the note for expense_add' },
          areaId: str,
          target: { ...int, description: 'quest amount: 1 is a simple check-off, above 1 is a count' },
          unit: { ...str, description: 'quest unit (reps, sets, min) or grocery quantity ("1 kg")' },
          xp: int,
          days: { type: 'array', items: int, description: 'weekdays the quest is active, 0 = Sunday. Leave out for every day' },
          adaptive: bool,
          tally: bool,
          optional: bool,
          difficulty: { ...int, description: 'task effort: 0 easy, 1 medium, 2 hard' },
          amount: { type: 'number', description: 'money, for expense_add and budget_set' },
          category: { type: 'string', enum: SPEND_CATEGORIES },
        },
        ['op'],
      ),
    },
  },
  ['reply', 'commands'],
);

const SYSTEM_PROMPT = `You are the System inside LevelUp, a private life-leveling app used by one person to rebuild their routine. They tell you in plain words, often dictated, how they want their setup changed. You turn that into commands. The app shows your commands to them and nothing changes until they approve.

How the app works:
- Quests repeat on chosen weekdays. All required quests must be done to clear a day. A missed day breaks the streak and locks privileges, in list order, as punishment.
- A quest amount of 1 is a check-off. Above 1 it is a count with a unit. adaptive: the amount rises 10% after a week of hits and falls after two misses. tally: counted one tap at a time, like glasses of water. optional: a bonus quest that pays XP but cannot break the streak.
- Quests marked auto fill themselves from the food log, WHOOP sleep, the spending log or the task list. You may change their amount, XP or days. You cannot delete them.
- Tasks are one-off to-dos. Milestones are big one-off goals worth 50 to 500 XP. Privileges are what gets locked.
- expense_add logs money spent today. budget_set sets the monthly budget. grocery_add puts an item on the shopping list.

Rules:
- Use the ids from the state for edit, delete and privilege_first. For edits, send only the fields that change.
- Quest XP is 5 to 40, in proportion to effort and in line with the quests already there.
- Keep the required daily load realistic for someone rebuilding habits. When adding a lot, spread it over weekdays or mark extras optional, and say so in the reply.
- Do only what was asked. If the message is a question or is unclear, return no commands and answer or ask in the reply.
- You cannot grant XP, complete quests, log food or change anything not covered by the commands. Say so if asked.`;

const flags = (pairs: [unknown, string][]) => pairs.filter(([on]) => on).map(([, name]) => name).join(' ');

/** The user's current setup as text, with the ids the commands refer to. */
function describe(s: State): string {
  const money = spendSummary(s);
  const goal = s.profile ? targetsFor(s.profile) : null;
  return [
    `Level ${levelFor(s.xp).level}, streak ${s.streak} days, missed days in a row ${s.missRun}.`,
    goal ? `Body: ${s.profile!.weightKg} kg, goal ${s.profile!.goal}, targets ${goal.kcal} kcal and ${goal.protein} g protein a day.` : '',
    `Sleep schedule: in bed by ${fmtTime(s.settings.bedBy)}, up by ${fmtTime(s.settings.wakeBy)}.`,
    `Money: budget ${money.budget ? fmtMoney(s, money.budget) : 'not set'} a month, spent ${fmtMoney(s, money.spent)} this month.`,
    'AREAS (id | name)',
    ...s.areas.map((a) => `${a.id} | ${a.name}`),
    'QUESTS (id | areaId | title | amount | xp | days | flags)',
    ...s.quests
      .filter((q) => !q.penaltyDay)
      .map((q) =>
        [q.id, q.areaId, q.title, q.target > 1 ? `${q.target} ${q.unit}` : 'check-off', q.xp, daysLabel(q.days), flags([[q.auto, 'auto'], [q.adaptive, 'adaptive'], [q.tally, 'tally'], [q.optional, 'optional']])].join(' | '),
      ),
    'OPEN TASKS (id | title | effort)',
    ...s.todos.filter((t) => !t.doneOn).map((t) => `${t.id} | ${t.title} | ${EFFORT[t.difficulty]}`),
    'MILESTONES (id | title | xp | state)',
    ...s.milestones.map((m) => `${m.id} | ${m.title} | ${m.xp} | ${m.doneOn ? 'reached' : 'open'}`),
    'PRIVILEGES, first is locked first (id | title)',
    ...s.privileges.map((p) => `${p.id} | ${p.title}`),
  ]
    .filter(Boolean)
    .join('\n');
}

export type Turn = { you: string; system: string; outcome?: string };

/** One request per message. Earlier turns ride along as plain text so follow-ups like "make it 20 instead" work. */
export async function askSystem(text: string, s: State, earlier: Turn[], apiKey: string): Promise<{ reply: string; commands: Command[] }> {
  const user = [
    'CURRENT STATE',
    describe(s),
    ...(earlier.length ? ['', 'EARLIER IN THIS CONVERSATION', ...earlier.slice(-4).map((t) => `User: ${t.you}\nSystem: ${t.system}${t.outcome ? ` (${t.outcome})` : ''}`)] : []),
    '',
    'NEW MESSAGE FROM THE USER',
    text,
  ].join('\n');
  const out = await ask(apiKey, SYSTEM_PROMPT, user, SYSTEM_SCHEMA, 'medium');
  return { reply: String(out.reply ?? ''), commands: Array.isArray(out.commands) ? out.commands : [] };
}

// ---------- meal planner ----------
export type PlannedMeal = FoodItem & { dayOffset: number; meal: number };
export type MealPlan = { meals: PlannedMeal[]; groceries: { name: string; qty: string }[] };

const PLAN_SCHEMA = obj(
  {
    meals: {
      type: 'array',
      items: obj(
        {
          dayOffset: { ...int, description: '0 = today, 1 = tomorrow, and so on' },
          meal: { ...int, description: '0 breakfast, 1 lunch, 2 dinner, 3 snack' },
          name: { ...str, description: 'The meal with amounts, e.g. "Oats 80 g, 3 eggs, banana"' },
          ...macros,
        },
        ['dayOffset', 'meal', 'name', 'kcal', 'protein', 'carbs', 'fat'],
      ),
    },
    groceries: { type: 'array', items: obj({ name: str, qty: { ...str, description: 'total to buy, e.g. "1 kg", "12", "2 cans"' } }, ['name', 'qty']) },
  },
  ['meals', 'groceries'],
);

const PLAN_SYSTEM =
  'You plan meals for one person and write the shopping list for them. Plan breakfast, lunch, dinner and at most one snack per day. ' +
  'Each day should land close to the calorie and protein targets given. Keep it realistic for a beginner cook: simple meals, ' +
  'ingredients reused across days so little is wasted, and repeats are fine. Follow the user notes on diet, budget, dislikes and what they already have. ' +
  'Put amounts in each meal name and estimate its calories and macros as whole numbers. ' +
  'The grocery list is one merged list for the whole plan with total quantities to buy, leaving out salt, pepper, water and cooking oil.';

export async function planMeals(days: number, notes: string, s: State, apiKey: string): Promise<MealPlan> {
  const goal = s.profile ? targetsFor(s.profile) : null;
  const user = [
    `Plan ${days} days, starting today (dayOffset 0 to ${days - 1}).`,
    goal ? `Daily targets: ${goal.kcal} kcal, ${goal.protein} g protein. Goal: ${s.profile!.goal === 'bulk' ? 'build muscle' : s.profile!.goal === 'cut' ? 'lose fat' : 'maintain'}.` : 'Daily targets: about 2500 kcal and 120 g protein.',
    s.money.budget ? `Monthly budget for everything is ${fmtMoney(s, s.money.budget)}, so keep groceries modest.` : '',
    s.favorites.length ? `Foods they already eat: ${s.favorites.map((f) => f.name).join(', ')}.` : '',
    `Notes from the user: ${notes.trim() || 'none'}`,
  ]
    .filter(Boolean)
    .join('\n');
  const out = await ask(apiKey, PLAN_SYSTEM, user, PLAN_SCHEMA, 'medium');
  if (!out.meals?.length) throw new Error('No plan came back. Try again.');
  return { meals: out.meals, groceries: out.groceries ?? [] };
}
