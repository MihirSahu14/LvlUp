// All game rules live here. Pure functions: no React, no storage, no clock (the day is passed in).

export type Area = { id: string; name: string; stat: string; color: string };

export type Auto = 'todos' | 'breakfast' | 'lunch' | 'dinner' | 'protein' | 'kcal' | 'sleep' | 'spend' | 'bed' | 'wake';

export type Quest = {
  id: string;
  areaId: string;
  title: string;
  target: number; // 1 = simple check-off, >1 = count
  unit: string;
  xp: number;
  days: number[]; // weekdays it is active, 0 = Sunday
  adaptive: boolean; // target moves with performance
  tally?: boolean; // counted one tap at a time (glasses of water), not done in one go (push-ups)
  baseTarget: number;
  hitRun: number;
  missRun: number;
  auto?: Auto; // progress follows other data (tasks, food log, sleep)
  optional?: boolean; // bonus quest: pays XP but is not needed to clear the day
  penaltyDay?: string; // exists for this one day only
};

export type Todo = { id: string; title: string; difficulty: number; createdOn: string; doneOn?: string; xp?: number; due?: string };
export type Fixed = { id: string; name: string; amount: number; day: number }; // a bill that comes every month, on this day of the month
export type Study = { goal: string; questId: string; sessions: string[]; at: number }; // `at`: the session up next
// Found in the user's email and waiting for a yes or no. Nothing from email is logged without a tap.
export type MailBill = { id: string; total: number; category: string; note: string; day: string };
export type MailTodo = { id: string; title: string; difficulty: number; due?: string };
export type LogEntry = { id: string; title: string; areaId: string; day: string; xp: number; lockId?: string };
export type DayRecord = { day: string; done: number; total: number; xp: number };
export type Profile = { sex: 'm' | 'f'; age: number; heightCm: number; weightKg: number; activity: number; goal: 'bulk' | 'cut' | 'keep' };
export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type FoodEntry = Macros & { id: string; day: string; meal: number; name: string };
export type Favorite = Macros & { name: string };
// bed and wake are minutes after midnight, phone time. A record is keyed by the day you woke up, so `bed` is the night before.
export type SleepRecord = { hours: number; performance?: number; recovery?: number; bed?: number; wake?: number; source: 'whoop' | 'manual' };
export type RecordEntry = { day: string; questId: string; title: string; amount: number; unit: string };
export type Privilege = { id: string; title: string };
export type Milestone = { id: string; title: string; xp: number; doneOn?: string };
export type Expense = { id: string; day: string; amount: number; category: string; note: string };
export type PlanMeal = Macros & { id: string; day: string; meal: number; name: string; eaten?: boolean };
export type Grocery = { id: string; name: string; qty: string; got: boolean; planned?: boolean }; // planned: added by the meal planner
export type Settings = {
  reminders: boolean;
  askedReminders: boolean;
  morningHour: number;
  eveningHour: number;
  bedBy: number; // sleep schedule, minutes after midnight
  wakeBy: number;
};

export type State = {
  v: 1;
  day: string;
  xp: number;
  stats: Record<string, number>;
  streak: number;
  bestStreak: number;
  areas: Area[];
  quests: Quest[];
  todos: Todo[];
  progress: Record<string, number>;
  awarded: Record<string, number>; // questId -> XP paid today, so undo is exact
  bonus: number; // all-clear bonus paid today
  dayXp: number;
  logs: LogEntry[];
  history: DayRecord[];
  dismissed: string[];
  profile: Profile | null;
  food: FoodEntry[];
  favorites: Favorite[];
  sleep: Record<string, SleepRecord>; // keyed by the day you woke up
  records: RecordEntry[]; // what was actually done on past days, for history and bests
  privileges: Privilege[]; // ordered: the first one is the first to be locked
  locked: string[]; // privilege ids revoked today
  broken: string[]; // locked privileges the user admitted to using today
  attempts: Record<string, number>; // privilege id -> times its locked app was opened today
  missRun: number; // missed days in a row
  milestones: Milestone[]; // big one-off goals
  spend: Expense[];
  money: {
    budget: number; // per calendar month, 0 = not set. With an income on file it is income − fixed bills − savings.
    symbol: string;
    income: number; // a month, after tax. 0 = not given, the budget is typed by hand
    save: number; // put aside each month
    fixed: Fixed[]; // rent, subscriptions: paid outside the budget
    limits: Record<string, number>; // spending category -> most to spend on it in a month
    review: { day: string; text: string; cuts: string[] } | null; // the last weekly review
  };
  study: Study | null; // the plan behind the study quest
  mail: { seen: string[]; bills: MailBill[]; todos: MailTodo[] }; // `seen`: email ids already read, so they are not offered twice
  plan: PlanMeal[]; // meals planned for today and the days ahead
  groceries: Grocery[];
  settings: Settings;
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const TODO_XP = [15, 30, 60];
export const LOG_XP = [10, 20, 40];
export const EFFORT = ['Easy', 'Medium', 'Hard'];
export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const DRINKS = 4; // FoodEntry.meal for a drink: counts toward calories, lives in the Tavern, never ticks a meal quest
// ponytail: typical servings (a 355 ml beer, a 150 ml glass of wine, a 44 ml shot); anything else is typed in with its own calories
export const DRINK_MENU = [
  { name: 'Beer', kcal: 150, carbs: 13 },
  { name: 'Light beer', kcal: 100, carbs: 6 },
  { name: 'Wine', kcal: 125, carbs: 4 },
  { name: 'Shot', kcal: 100, carbs: 0 },
  { name: 'Cocktail', kcal: 200, carbs: 15 },
  { name: 'Seltzer', kcal: 100, carbs: 2 },
];
export const ACTIVITY = ['Mostly sitting', 'Lightly active', 'Active', 'Very active'];
export const CLEAR_BONUS = 50;
export const BREAK_XP = 50; // XP lost for using a locked privilege
export const SPEND_CATEGORIES = ['Groceries', 'Eating out', 'Transport', 'Bills', 'Fun', 'Shopping', 'Health', 'Other'];
const SPEND_QUEST = "Log today's spending";
const STUDY_QUEST = 'Study or skill work';

// ---------- dates ----------
const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (k: string, n: number) => {
  const d = parseDay(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};

let seq = 0;
export const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---------- levels and ranks ----------
// Tuned by simulation so rank S (level 70, 70,242 XP) takes at least 3 months: 91 flawless days doing
// every bonus quest, or about 4 months of cleared days on core quests alone. Raise the 27 to slow it down.
export const xpNeed = (level: number) => 100 + (level - 1) * 27;

export function levelFor(xp: number) {
  let level = 1;
  let into = Math.max(0, xp);
  while (into >= xpNeed(level)) {
    into -= xpNeed(level);
    level++;
  }
  return { level, into, need: xpNeed(level) };
}

export const RANKS = [
  { rank: 'E', min: 1, title: 'Rookie', color: '#868A93' },
  { rank: 'D', min: 10, title: 'Striver', color: '#B37D4E' },
  { rank: 'C', min: 20, title: 'Challenger', color: '#B9C0CA' },
  { rank: 'B', min: 35, title: 'Veteran', color: '#C8A55A' },
  { rank: 'A', min: 50, title: 'Elite', color: '#7FC4C0' },
  { rank: 'S', min: 70, title: 'Legend', color: '#F1E3B0' },
];
export const rankFor = (level: number) => [...RANKS].reverse().find((r) => level >= r.min)!;
export const nextRank = (level: number) => RANKS.find((r) => r.min > level);

export const streakMult = (streak: number) => 1 + Math.min(streak, 30) * 0.02;

export function grade(done: number, total: number) {
  if (total === 0) return '-';
  const p = done / total;
  return p >= 1 ? 'S' : p >= 0.8 ? 'A' : p >= 0.6 ? 'B' : p >= 0.4 ? 'C' : p >= 0.2 ? 'D' : 'E';
}

// ---------- defaults ----------
const quest = (areaId: string, title: string, xp: number, target = 1, unit = '', extra: Partial<Quest> = {}): Quest => ({
  id: newId(),
  areaId,
  title,
  target,
  unit,
  xp,
  days: ALL_DAYS,
  adaptive: false,
  baseTarget: target,
  hitRun: 0,
  missRun: 0,
  ...extra,
});

export function initial(today: string): State {
  return {
    v: 1,
    day: today,
    xp: 0,
    stats: {},
    streak: 0,
    bestStreak: 0,
    areas: [
      { id: 'meals', name: 'Meals', stat: 'Vitality', color: '#5FA883' },
      { id: 'tasks', name: 'Tasks', stat: 'Focus', color: '#6A93D8' },
      { id: 'training', name: 'Training', stat: 'Strength', color: '#C8574E' },
      { id: 'care', name: 'Care', stat: 'Presence', color: '#C77BA0' },
      { id: 'home', name: 'Home', stat: 'Order', color: '#48A69E' },
      { id: 'mind', name: 'Mind', stat: 'Intellect', color: '#A9AD62' },
      { id: 'money', name: 'Money', stat: 'Wealth', color: '#C8A55A' },
      { id: 'discipline', name: 'Discipline', stat: 'Willpower', color: '#9480CC' },
    ],
    quests: [
      quest('meals', 'Breakfast', 10, 1, '', { auto: 'breakfast' }),
      quest('meals', 'Lunch', 10, 1, '', { auto: 'lunch' }),
      quest('meals', 'Dinner', 10, 1, '', { auto: 'dinner' }),
      quest('meals', 'Protein', 20, 120, 'g', { auto: 'protein' }),
      quest('meals', 'Calories', 15, 2500, 'kcal', { auto: 'kcal', optional: true }),
      quest('meals', 'Water', 15, 8, 'glasses', { tally: true }),
      quest('tasks', 'Clear tasks', 15, 2, 'tasks', { auto: 'todos', adaptive: true }),
      quest('training', 'Push-ups', 15, 10, 'reps', { adaptive: true }),
      quest('training', 'Squats', 15, 15, 'reps', { adaptive: true }),
      quest('training', 'Plank', 15, 30, 'sec', { adaptive: true }),
      quest('care', 'Shower', 10),
      quest('care', 'Brush teeth', 10, 2, 'times', { tally: true }),
      quest('care', 'Skincare', 5, 1, '', { optional: true }),
      quest('care', 'Shave or groom', 5, 1, '', { optional: true }),
      quest('care', 'Clean clothes', 5, 1, '', { optional: true }),
      quest('home', '10-minute tidy', 10),
      quest('home', 'Dishes done', 10),
      quest('mind', STUDY_QUEST, 20, 30, 'min', { adaptive: true }),
      quest('money', SPEND_QUEST, 5, 1, '', { optional: true, auto: 'spend' }),
      quest('money', 'Weekly budget review', 15, 1, '', { optional: true, days: [0] }),
      quest('discipline', 'Sleep 7+ hours', 20, 7, 'hours', { auto: 'sleep' }),
      quest('discipline', 'Up on time', 15, 1, '', { auto: 'wake' }),
      quest('discipline', 'No phone for first 30 min', 15),
      quest('discipline', 'In bed on time', 15, 1, '', { auto: 'bed' }),
    ],
    todos: [],
    progress: {},
    awarded: {},
    bonus: 0,
    dayXp: 0,
    logs: [],
    history: [],
    dismissed: [],
    profile: null,
    food: [],
    favorites: [],
    sleep: {},
    records: [],
    privileges: ['Video games', 'Social media', 'Streaming and YouTube', 'Takeout and junk food'].map((title) => ({ id: newId(), title })),
    locked: [],
    broken: [],
    attempts: {},
    missRun: 0,
    milestones: [],
    spend: [],
    money: { budget: 0, symbol: '$', income: 0, save: 0, fixed: [], limits: {}, review: null },
    study: null,
    mail: { seen: [], bills: [], todos: [] },
    plan: [],
    groceries: [],
    settings: { reminders: false, askedReminders: false, morningHour: 8, eveningHour: 20, bedBy: 23 * 60 + 30, wakeBy: 7 * 60 },
  };
}

/** Turn whatever was in storage into a valid, up-to-date State. */
export function hydrate(raw: unknown, today: string): State {
  const base = initial(today);
  if (!raw || typeof raw !== 'object' || (raw as State).v !== 1 || !Array.isArray((raw as State).quests)) return base;
  const r = raw as State;
  // Older saves: wire the default quests that now follow data (spending log, WHOOP bed and wake times).
  const wire: Record<string, Auto> = { [SPEND_QUEST]: 'spend', 'Up on time': 'wake', 'In bed on time': 'bed' };
  const quests = r.quests.map((q) => (!q.auto && wire[q.title] ? { ...q, auto: wire[q.title] } : q));
  return rollover({ ...base, ...r, quests, money: { ...base.money, ...r.money }, mail: { ...base.mail, ...r.mail }, settings: { ...base.settings, ...r.settings } }, today);
}

// ---------- queries ----------
export const questsFor = (s: State, day = s.day) => {
  const wd = parseDay(day).getDay();
  return s.quests.filter((q) => (q.penaltyDay ? q.penaltyDay === day : q.days.includes(wd)));
};
/** The quests that decide whether a day is cleared. Bonus quests are left out. */
export const coreFor = (s: State, day = s.day) => questsFor(s, day).filter((q) => !q.optional);
export const isDone = (s: State, q: Quest) => (s.progress[q.id] ?? 0) >= q.target;

// A day is kept at 80% of the required quests, so one late night or a skipped shower does not cost the streak
// and a privilege. Doing all of them still pays the all-clear bonus. Change PASS to make the game stricter or softer.
export const PASS = 0.8;
export const passMark = (total: number) => Math.ceil(total * PASS);
export const passed = (done: number, total: number) => total > 0 && done >= passMark(total);
/** Quests still needed today to keep the streak. */
export const remaining = (s: State) => {
  const core = coreFor(s);
  return Math.max(0, passMark(core.length) - core.filter((q) => isDone(s, q)).length);
};

export function foodTotals(s: State, day = s.day): Macros {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const f of s.food) {
    if (f.day !== day) continue;
    t.kcal += f.kcal;
    t.protein += f.protein;
    t.carbs += f.carbs;
    t.fat += f.fat;
  }
  return t;
}

export const fmtTime = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${pad(m % 60)} ${m % 1440 < 720 ? 'AM' : 'PM'}`;
const sinceNoon = (m: number) => (m + 720) % 1440; // so 11:50 PM sorts before 12:20 AM

/** Did last night's sleep keep the schedule? `bed` is the night before `day`. Undefined where there is no time on record. */
export function onTime(s: State, day = s.day): { bed?: boolean; wake?: boolean } {
  const r = s.sleep[day];
  return {
    bed: r?.bed == null ? undefined : sinceNoon(r.bed) <= sinceNoon(s.settings.bedBy),
    wake: r?.wake == null ? undefined : r.wake <= s.settings.wakeBy,
  };
}

/** Progress that comes from other data. `undefined` means there is no data, so the quest can be ticked by hand. */
export function autoValue(s: State, q: Quest): number | undefined {
  switch (q.auto) {
    case 'todos':
      return s.todos.filter((t) => t.doneOn === s.day).length;
    case 'breakfast':
    case 'lunch':
    case 'dinner':
      return s.food.some((f) => f.day === s.day && MEALS[f.meal]?.toLowerCase() === q.auto) ? q.target : undefined;
    case 'protein':
      return Math.round(foodTotals(s).protein);
    case 'kcal':
      return Math.round(foodTotals(s).kcal);
    case 'sleep':
      return s.sleep[s.day] ? Math.round(s.sleep[s.day].hours * 10) / 10 : undefined;
    case 'spend':
      return s.spend.some((e) => e.day === s.day) ? q.target : undefined;
    case 'bed':
    case 'wake': {
      const ok = onTime(s)[q.auto]; // no bed or wake time recorded: ticked by hand
      return ok === undefined ? undefined : ok ? q.target : 0;
    }
    default:
      return undefined;
  }
}

// ---------- XP ----------
function gain(s: State, areaId: string, xp: number, stat: number): State {
  return {
    ...s,
    xp: Math.max(0, s.xp + xp),
    dayXp: Math.max(0, s.dayXp + xp),
    stats: stat ? { ...s.stats, [areaId]: Math.max(0, (s.stats[areaId] ?? 0) + stat) } : s.stats,
  };
}

function settleBonus(s: State): State {
  const qs = coreFor(s);
  const clear = qs.length > 0 && qs.every((q) => isDone(s, q));
  if (clear && !s.bonus) {
    const b = Math.round(CLEAR_BONUS * streakMult(s.streak));
    return { ...s, xp: s.xp + b, dayXp: s.dayXp + b, bonus: b };
  }
  if (!clear && s.bonus) return { ...s, xp: Math.max(0, s.xp - s.bonus), dayXp: Math.max(0, s.dayXp - s.bonus), bonus: 0 };
  return s;
}

export function setProgress(s: State, questId: string, amount: number): State {
  const q = s.quests.find((x) => x.id === questId);
  if (!q) return s;
  const value = Math.max(0, amount); // may go past the target: doing more than asked is recorded
  const was = questId in s.awarded;
  const now = value >= q.target;
  let n: State = { ...s, progress: { ...s.progress, [questId]: value } };
  if (!was && now) {
    const xp = Math.round(q.xp * streakMult(s.streak));
    n = gain(n, q.areaId, xp, 1);
    n.awarded = { ...n.awarded, [questId]: xp };
  } else if (was && !now) {
    n = gain(n, q.areaId, -s.awarded[questId], -1);
    const { [questId]: _, ...rest } = n.awarded;
    n.awarded = rest;
  }
  return settleBonus(n);
}

/** Tap behaviour: tallies step by one, everything else toggles. */
export const isStepper = (q: Quest) => !q.auto && !!q.tally && q.target > 1;
export function tapQuest(s: State, questId: string): State {
  const q = s.quests.find((x) => x.id === questId);
  if (!q || (q.auto && autoValue(s, q) !== undefined)) return s;
  const cur = s.progress[questId] ?? 0;
  if (isStepper(q)) return setProgress(s, questId, cur >= q.target ? 0 : cur + 1);
  return setProgress(s, questId, cur >= q.target ? 0 : q.target);
}

// Re-check every quest after an edit so XP and the bonus stay consistent.
function resync(s: State): State {
  let n = s;
  for (const q of questsFor(n)) {
    const value = autoValue(n, q) ?? n.progress[q.id] ?? 0;
    n = setProgress(n, q.id, value);
  }
  return settleBonus(n);
}

// ---------- quests and areas ----------
export function saveQuest(s: State, q: Partial<Quest> & { title: string; areaId: string }): State {
  const target = Math.max(1, Math.round(q.target ?? 1));
  const old = s.quests.find((x) => x.id === q.id);
  const clean: Quest = {
    ...quest(q.areaId, q.title.trim(), Math.max(0, Math.round(q.xp ?? 15)), target, q.unit ?? ''),
    ...old,
    ...q,
    title: q.title.trim(),
    target,
    days: q.days?.length ? q.days : old?.days ?? ALL_DAYS,
    adaptive: !!q.adaptive && (target > 1 || (old?.baseTarget ?? 1) > 1), // an adapted-down target of 1 can still grow back
    baseTarget: old && old.target === target ? old.baseTarget : target,
  };
  if (!old) clean.id = newId();
  const quests = old ? s.quests.map((x) => (x.id === old.id ? clean : x)) : [...s.quests, clean];
  return resync({ ...s, quests });
}

export function deleteQuest(s: State, id: string): State {
  const { [id]: _p, ...progress } = s.progress;
  const { [id]: _a, ...awarded } = s.awarded; // XP already earned today is kept
  return resync({ ...s, quests: s.quests.filter((q) => q.id !== id), progress, awarded });
}

export function saveArea(s: State, a: { id?: string; name: string; stat: string; color: string }): State {
  if (a.id) return { ...s, areas: s.areas.map((x) => (x.id === a.id ? { ...x, ...a, id: x.id } : x)) };
  return { ...s, areas: [...s.areas, { ...a, id: newId() }] };
}

export function deleteArea(s: State, id: string): State {
  if (s.areas.length <= 1 || id === 'tasks') return s;
  let n = s;
  for (const q of s.quests.filter((x) => x.areaId === id)) n = deleteQuest(n, q.id);
  return { ...n, areas: n.areas.filter((a) => a.id !== id) };
}

// ---------- tasks ----------
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const daysBetween = (from: string, to: string) => Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 864e5);

export function addTodo(s: State, title: string, difficulty: number, due?: string): State {
  if (!title.trim()) return s;
  return { ...s, todos: [...s.todos, { id: newId(), title: title.trim(), difficulty, createdOn: s.day, due: isDay(due) ? due : undefined }] };
}

/** Open tasks in the order to do them: overdue and soonest due first, then the oldest. */
export const openTodos = (s: State) =>
  s.todos.filter((t) => !t.doneOn).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.createdOn.localeCompare(b.createdOn));

/** The tasks the Clear tasks quest still wants today, by name. Any finished task counts; these are the ones to start with. */
export function todaysTodos(s: State): Todo[] {
  const q = questsFor(s).find((x) => x.auto === 'todos');
  return q ? openTodos(s).slice(0, Math.max(0, q.target - s.todos.filter((t) => t.doneOn === s.day).length)) : [];
}

export function dueLabel(s: State, t: Todo): string {
  if (!t.due) return '';
  const n = daysBetween(s.day, t.due);
  if (n < 0) return `overdue ${-n} ${n === -1 ? 'day' : 'days'}`;
  return n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : n < 7 ? `due ${DAY3[parseDay(t.due).getDay()]}` : `due in ${n} days`;
}

/** Swap one vague task for the concrete steps it is made of. They keep its place and its due date. */
export function splitTodo(s: State, id: string, steps: { title: string; difficulty?: number }[]): State {
  const t = s.todos.find((x) => x.id === id && !x.doneOn);
  const parts = (Array.isArray(steps) ? steps : [])
    .map((p) => ({ title: short(p?.title), difficulty: clamp(p?.difficulty, 0, 2, 0) }))
    .filter((p) => p.title)
    .slice(0, 6);
  if (!t || parts.length < 2) return s;
  return { ...s, todos: s.todos.flatMap((x) => (x.id === id ? parts.map((p) => ({ id: newId(), ...p, createdOn: t.createdOn, due: t.due })) : [x])) };
}

export function toggleTodo(s: State, id: string): State {
  const t = s.todos.find((x) => x.id === id);
  if (!t) return s;
  let n: State;
  if (t.doneOn) {
    n = gain(s, 'tasks', -(t.xp ?? 0), -1);
    n.todos = s.todos.map((x) => (x.id === id ? { ...x, doneOn: undefined, xp: undefined } : x));
  } else {
    const xp = Math.round(TODO_XP[t.difficulty] * streakMult(s.streak));
    n = gain(s, 'tasks', xp, 1);
    n.todos = s.todos.map((x) => (x.id === id ? { ...x, doneOn: s.day, xp } : x));
  }
  return resync(n);
}

export const deleteTodo = (s: State, id: string): State => ({ ...s, todos: s.todos.filter((t) => t.id !== id || t.doneOn) });

// ---------- study plan ----------
// "Study 30 min" says nothing about what to do. A plan is a list of named sessions; the study quest shows the next one,
// and finishing the quest moves the plan on at midnight.
/** Start a plan. It hangs on the study quest, which is made again if it was deleted. */
export function setStudy(s: State, goal: string, sessions: string[]): State {
  const list = (Array.isArray(sessions) ? sessions : [])
    .map((t) => String(t ?? '').trim().slice(0, 90))
    .filter(Boolean)
    .slice(0, 30);
  if (!short(goal) || !list.length) return s;
  let n = s;
  let q = s.quests.find((x) => x.id === s.study?.questId) ?? s.quests.find((x) => x.title === STUDY_QUEST);
  if (!q) {
    n = saveQuest(s, { title: STUDY_QUEST, areaId: (s.areas.find((a) => a.id === 'mind') ?? s.areas[0]).id, target: 30, unit: 'min', xp: 20, adaptive: true });
    q = n.quests.at(-1)!;
  }
  return { ...n, study: { goal: short(goal), questId: q.id, sessions: list, at: 0 } };
}
/** The session the quest is asking for today. Undefined when there is no plan or it has run out. */
export const studyToday = (s: State, q: Quest) => (s.study?.questId === q.id ? s.study.sessions[s.study.at] : undefined);

// ---------- log anything ----------
export function logActivity(s: State, title: string, areaId: string, effort: number): State {
  if (!title.trim()) return s;
  const xp = Math.round(LOG_XP[effort] * streakMult(s.streak));
  const n = gain(s, areaId, xp, 1);
  n.logs = [{ id: newId(), title: title.trim(), areaId, day: s.day, xp }, ...s.logs].slice(0, 300);
  return n;
}

export function deleteLog(s: State, id: string): State {
  const l = s.logs.find((x) => x.id === id);
  if (!l) return s;
  const n = gain(s, l.areaId, -l.xp, l.xp < 0 ? 0 : -1);
  n.logs = s.logs.filter((x) => x.id !== id);
  if (l.lockId) n.broken = s.broken.filter((x) => x !== l.lockId);
  return n;
}

/** Something logged on 3+ separate days in the last two weeks that is not a quest yet. */
export function suggestion(s: State): { title: string; areaId: string } | null {
  const since = addDays(s.day, -14);
  const taken = new Set([...s.quests.map((q) => q.title.toLowerCase()), ...s.dismissed]);
  const days = new Map<string, Set<string>>();
  for (const l of s.logs) {
    const key = l.title.toLowerCase();
    if (l.day < since || l.xp < 0 || taken.has(key)) continue;
    if (!days.has(key)) days.set(key, new Set());
    days.get(key)!.add(l.day);
    if (days.get(key)!.size >= 3) return { title: l.title, areaId: l.areaId };
  }
  return null;
}

export const dismissSuggestion = (s: State, title: string): State => ({ ...s, dismissed: [...s.dismissed, title.toLowerCase()] });

// ---------- quick edits and sets ----------
/** Add reps, minutes or any amount on top of what is already logged today. */
export function logAmount(s: State, questId: string, amount: number): State {
  const q = s.quests.find((x) => x.id === questId);
  if (!q || q.auto || !(amount > 0)) return s;
  return setProgress(s, questId, (s.progress[questId] ?? 0) + amount);
}

export function adjustTarget(s: State, questId: string, delta: number): State {
  const q = s.quests.find((x) => x.id === questId);
  if (!q) return s;
  return saveQuest(s, { ...q, target: Math.max(1, q.target + delta) });
}

// ---------- body, food, sleep ----------
/** Daily calorie and protein targets (Mifflin-St Jeor). An estimate, not medical advice. */
export function targetsFor(p: Profile) {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const burn = bmr * [1.2, 1.375, 1.55, 1.725][p.activity];
  const kcal = Math.round((burn * { bulk: 1.1, cut: 0.8, keep: 1 }[p.goal]) / 50) * 50;
  const protein = Math.round(p.weightKg * { bulk: 1.8, cut: 2, keep: 1.6 }[p.goal]);
  return { kcal, protein, burn: Math.round(burn) };
}

export function saveProfile(s: State, profile: Profile): State {
  const t = targetsFor(profile);
  const quests = s.quests.map((q) =>
    q.auto === 'protein' ? { ...q, target: t.protein, baseTarget: t.protein } : q.auto === 'kcal' ? { ...q, target: t.kcal, baseTarget: t.kcal } : q,
  );
  return resync({ ...s, profile, quests });
}

const whole = (n: unknown) => Math.max(0, Math.round(Number(n) || 0));
export function addFood(s: State, meal: number, items: (Partial<Macros> & { name: string })[]): State {
  const entries = items
    .filter((i) => i.name.trim())
    .map((i) => ({ id: newId(), day: s.day, meal, name: i.name.trim(), kcal: whole(i.kcal), protein: whole(i.protein), carbs: whole(i.carbs), fat: whole(i.fat) }));
  return entries.length ? resync({ ...s, food: [...s.food, ...entries] }) : s;
}

/** Log drinks. Each one becomes its own food entry, so "3 beers" is three rows of one beer. Also takes what the AI estimated, so it is clamped. */
export function addDrinks(s: State, items: { name: string; kcal: number; carbs?: number; count?: number }[]): State {
  return addFood(
    s,
    DRINKS,
    items.flatMap((i) => Array.from({ length: clamp(i.count, 1, 20, 1) }, () => ({ name: short(i.name), kcal: Math.min(whole(i.kcal), 2000), carbs: Math.min(whole(i.carbs), 300) }))),
  );
}

/** The Tavern: every drink is one food entry, so one tap is one drink. */
export function drinkSummary(s: State) {
  const all = s.food.filter((f) => f.meal === DRINKS);
  const today = all.filter((f) => f.day === s.day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(s.day, i - 6));
  const week = days.map((d) => all.filter((f) => f.day === d).length);
  const rows = [...new Set(today.map((f) => f.name))].map((name) => {
    const same = today.filter((f) => f.name === name);
    return { name, n: same.length, kcal: same.reduce((n, f) => n + f.kcal, 0), lastId: same[same.length - 1].id };
  });
  const since = addDays(s.day, -29);
  const counts: Record<string, number> = {};
  for (const f of all) if (f.day >= since) counts[f.name] = (counts[f.name] ?? 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  // Drinks typed in before become one-tap buttons: most logged first, with the numbers they were last logged with.
  const menu = new Set(DRINK_MENU.map((m) => m.name));
  const typed = all.filter((f) => !menu.has(f.name));
  const yours = [...new Set(typed.map((f) => f.name))]
    .map((name) => ({ name, n: typed.filter((f) => f.name === name).length, last: typed.filter((f) => f.name === name).pop()! }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6)
    .map(({ name, last }) => ({ name, kcal: last.kcal, carbs: last.carbs }));
  return {
    yours,
    days,
    week, // drinks on each of the last 7 days, today last
    today: today.length,
    kcal: today.reduce((n, f) => n + f.kcal, 0),
    rows, // today's drinks grouped by name
    weekTotal: week.reduce((n, v) => n + v, 0),
    weekKcal: all.filter((f) => f.day >= days[0]).reduce((n, f) => n + f.kcal, 0),
    dryDays: week.filter((n) => n === 0).length,
    usual: top ? { name: top[0], n: top[1] } : undefined, // most logged in the last 30 days
  };
}

// When the data behind an automatic quest is removed, its tick goes with it.
function dropAuto(s: State): State {
  const progress = { ...s.progress };
  for (const q of questsFor(s)) if (q.auto && autoValue(s, q) === undefined) delete progress[q.id];
  return resync({ ...s, progress });
}

export const deleteFood = (s: State, id: string): State => dropAuto({ ...s, food: s.food.filter((f) => f.id !== id) });

export function toggleFavorite(s: State, f: Favorite): State {
  const same = (x: Favorite) => x.name.toLowerCase() === f.name.toLowerCase();
  const favorites = s.favorites.some(same)
    ? s.favorites.filter((x) => !same(x))
    : [...s.favorites, { name: f.name, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat }];
  return { ...s, favorites };
}

export function setSleep(s: State, day: string, rec: SleepRecord | null): State {
  const { [day]: _, ...rest } = s.sleep;
  return rec ? resync({ ...s, sleep: { ...rest, [day]: rec } }) : dropAuto({ ...s, sleep: rest });
}

// ---------- privileges (the real punishment) ----------
// Miss a day: the first privilege is locked the next day. Each further missed day in a row locks one more.
// One cleared day unlocks everything. The app cannot block anything; it is an honour system with an XP fine.
export const lockedPrivileges = (s: State) => s.privileges.filter((p) => s.locked.includes(p.id));
/** What will be locked tomorrow if today is missed. */
export const atStake = (s: State) => s.privileges.slice(0, s.missRun + 1);

export function addPrivilege(s: State, title: string): State {
  if (!title.trim()) return s;
  return { ...s, privileges: [...s.privileges, { id: newId(), title: title.trim() }] };
}

export const deletePrivilege = (s: State, id: string): State => ({
  ...s,
  privileges: s.privileges.filter((p) => p.id !== id),
  locked: s.locked.filter((x) => x !== id),
});

export function movePrivilegeUp(s: State, id: string): State {
  const i = s.privileges.findIndex((p) => p.id === id);
  if (i < 1) return s;
  const privileges = [...s.privileges];
  [privileges[i - 1], privileges[i]] = [privileges[i], privileges[i - 1]];
  return { ...s, privileges };
}

// ---------- phone lock: a Shortcuts automation sends a locked app's opener back to LvlUp ----------
export const GATE_XP = 10; // XP lost each time a locked app is opened
export const GATE_MAX = 5; // only the first tries of a day are fined, so a stuck automation cannot drain everything
export const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]/g, '');
export const gateTarget = (s: State, app: string) => s.privileges.find((p) => slug(p.title) === slug(app));

/** The text the automation reads: one "day:app" line per privilege that is free today. No line means locked, so an old file locks everything. */
// ponytail: the automation matches with "contains", so one privilege name must not be the start of another (insta, instagram)
export const gateFile = (s: State) => s.privileges.filter((p) => !s.locked.includes(p.id)).map((p) => `${s.day}:${slug(p.title)}\n`).join('');

/** A locked app was opened and the automation sent the user here: count it and take the fine. */
export function gateAttempt(s: State, app: string): State {
  const p = gateTarget(s, app);
  if (!p || !s.locked.includes(p.id)) return s;
  const tries = (s.attempts[p.id] ?? 0) + 1;
  const n = gain(s, '', tries <= GATE_MAX ? -Math.min(GATE_XP, s.xp) : 0, 0);
  n.dayXp = s.dayXp; // a fine is not negative progress for today's earnings
  n.attempts = { ...s.attempts, [p.id]: tries };
  return n;
}

/** The user admits to using a locked privilege: pay the fine. */
export function breakLock(s: State, id: string): State {
  const p = s.privileges.find((x) => x.id === id);
  if (!p || !s.locked.includes(id) || s.broken.includes(id)) return s;
  const fine = Math.min(BREAK_XP, s.xp);
  const n = gain(s, '', -fine, 0);
  n.dayXp = s.dayXp; // a fine is not negative progress for today's earnings
  n.broken = [...s.broken, id];
  n.logs = [{ id: newId(), title: `Broke lock: ${p.title}`, areaId: '', day: s.day, xp: -fine, lockId: id }, ...s.logs].slice(0, 300);
  return n;
}

// ---------- milestones ----------
// Big one-off goals ("20 push-ups in one set"). Paid once at face value: no streak multiplier.
export const MILESTONE_XP = [100, 250, 500];

const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export function addMilestone(s: State, title: string, xp: number): State {
  if (!title.trim()) return s;
  return { ...s, milestones: [...s.milestones, { id: newId(), title: title.trim(), xp: clamp(xp, 50, 500, 100) }] };
}

export function toggleMilestone(s: State, id: string): State {
  const m = s.milestones.find((x) => x.id === id);
  if (!m) return s;
  const n = gain(s, '', m.doneOn ? -m.xp : m.xp, 0);
  n.milestones = s.milestones.map((x) => (x.id === id ? { ...x, doneOn: m.doneOn ? undefined : s.day } : x));
  return n;
}

/** Deleting a reached milestone keeps its XP. */
export const deleteMilestone = (s: State, id: string): State => ({ ...s, milestones: s.milestones.filter((m) => m.id !== id) });

// ---------- the System: changes asked for in plain words ----------
// The AI writes these commands, the app shows them, the user approves. They are untrusted input:
// unknown ids are skipped and every number is clamped, so no wording can mint XP or corrupt the save.
export type Command = {
  op:
    | 'quest_add'
    | 'quest_edit'
    | 'quest_delete'
    | 'task_add'
    | 'task_delete'
    | 'milestone_add'
    | 'milestone_delete'
    | 'privilege_add'
    | 'privilege_delete'
    | 'privilege_first'
    | 'expense_add'
    | 'budget_set'
    | 'grocery_add';
  amount?: number; // money, for expense_add and budget_set
  category?: string;
  id?: string;
  title?: string;
  areaId?: string;
  target?: number;
  unit?: string;
  xp?: number;
  days?: number[];
  adaptive?: boolean;
  tally?: boolean;
  optional?: boolean;
  difficulty?: number;
  due?: string;
};

const DAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const daysLabel = (days: number[]) => (days.length === 7 ? 'Every day' : [...days].sort().map((d) => DAY3[d]).join(' '));
const short = (v: unknown) => String(v ?? '').trim().slice(0, 60);
const amount = (q: { target: number; unit: string }) => (q.target > 1 ? `${q.target} ${q.unit}`.trim() : 'check-off');

function runCommand(s: State, c: Command): { s: State; label: string } | null {
  const title = short(c.title);
  const days = Array.isArray(c.days) ? ALL_DAYS.filter((d) => c.days!.includes(d)) : [];
  switch (c.op) {
    case 'quest_add': {
      if (!title) return null;
      const q = {
        title,
        areaId: (s.areas.find((a) => a.id === c.areaId) ?? s.areas[0]).id,
        target: clamp(c.target, 1, 100000, 1),
        unit: short(c.unit),
        xp: clamp(c.xp, 5, 40, 15),
        days: days.length ? days : ALL_DAYS,
        adaptive: !!c.adaptive,
        tally: !!c.tally,
        optional: !!c.optional,
      };
      const label = `New quest: ${title}${q.target > 1 ? `, ${amount(q)}` : ''} · ${daysLabel(q.days)} · +${q.xp} XP${q.optional ? ' · bonus' : ''}`;
      return { s: saveQuest(s, q), label };
    }
    case 'quest_edit': {
      const old = s.quests.find((q) => q.id === c.id && !q.penaltyDay);
      if (!old) return null;
      const q: Quest = {
        ...old,
        title: title || old.title,
        areaId: old.auto ? old.areaId : s.areas.find((a) => a.id === c.areaId)?.id ?? old.areaId,
        target: c.target == null ? old.target : clamp(c.target, 1, 100000, old.target),
        unit: c.unit == null ? old.unit : short(c.unit),
        xp: c.xp == null ? old.xp : clamp(c.xp, 5, 40, old.xp),
        days: days.length ? days : old.days,
        adaptive: c.adaptive ?? old.adaptive,
        tally: old.auto ? old.tally : c.tally ?? old.tally,
        optional: c.optional ?? old.optional,
      };
      const parts = [
        q.title !== old.title && `renamed to ${q.title}`,
        amount(q) !== amount(old) && `${amount(old)} to ${amount(q)}`,
        q.xp !== old.xp && `+${old.xp} to +${q.xp} XP`,
        daysLabel(q.days) !== daysLabel(old.days) && daysLabel(q.days),
        !!q.optional !== !!old.optional && (q.optional ? 'now a bonus quest' : 'now required'),
        q.target > 1 && q.adaptive !== old.adaptive && (q.adaptive ? 'adapts to you' : 'fixed amount'),
        q.target > 1 && !!q.tally !== !!old.tally && (q.tally ? 'counted one at a time' : 'done in one go'),
        q.areaId !== old.areaId && `moved to ${s.areas.find((a) => a.id === q.areaId)?.name}`,
      ].filter(Boolean);
      return parts.length ? { s: saveQuest(s, q), label: `Change ${old.title}: ${parts.join(', ')}` } : null;
    }
    case 'quest_delete': {
      const old = s.quests.find((q) => q.id === c.id && !q.penaltyDay && !q.auto); // auto quests are wired to the food log, sleep and tasks
      return old ? { s: deleteQuest(s, old.id), label: `Remove quest: ${old.title}` } : null;
    }
    case 'task_add': {
      const d = clamp(c.difficulty, 0, 2, 1);
      const due = isDay(c.due) ? c.due : undefined;
      return title ? { s: addTodo(s, title, d, due), label: `New task: ${title} (${EFFORT[d]}${due ? `, due ${due}` : ''})` } : null;
    }
    case 'task_delete': {
      const t = s.todos.find((x) => x.id === c.id && !x.doneOn);
      return t ? { s: deleteTodo(s, t.id), label: `Remove task: ${t.title}` } : null;
    }
    case 'milestone_add': {
      const xp = clamp(c.xp, 50, 500, 100);
      return title ? { s: addMilestone(s, title, xp), label: `New milestone: ${title} · +${xp} XP` } : null;
    }
    case 'milestone_delete': {
      const m = s.milestones.find((x) => x.id === c.id);
      return m ? { s: deleteMilestone(s, m.id), label: `Remove milestone: ${m.title}` } : null;
    }
    case 'privilege_add':
      if (!title || s.privileges.some((p) => p.title.toLowerCase() === title.toLowerCase())) return null;
      return { s: addPrivilege(s, title), label: `New privilege at stake: ${title}` };
    case 'privilege_delete': {
      const p = s.privileges.find((x) => x.id === c.id);
      return p ? { s: deletePrivilege(s, p.id), label: `Remove privilege: ${p.title}` } : null;
    }
    case 'privilege_first': {
      const p = s.privileges.find((x) => x.id === c.id);
      if (!p || s.privileges[0] === p) return null;
      return { s: { ...s, privileges: [p, ...s.privileges.filter((x) => x !== p)] }, label: `First to be locked: ${p.title}` };
    }
    case 'expense_add': {
      const amt = cents(c.amount);
      if (!amt) return null;
      const n = addExpense(s, amt, String(c.category ?? ''), title);
      const e = n.spend.at(-1)!;
      return { s: n, label: `Log spending: ${fmtMoney(s, e.amount)} · ${e.category}${e.note ? ` · ${e.note}` : ''}` };
    }
    case 'budget_set': {
      const amt = cents(c.amount);
      return amt ? { s: setBudget(s, amt, s.money.symbol), label: `Monthly budget: ${fmtMoney(s, amt)}` } : null;
    }
    case 'grocery_add':
      return title ? { s: addGrocery(s, title, short(c.unit)), label: `Grocery list: ${title}${c.unit ? `, ${short(c.unit)}` : ''}` } : null;
    default:
      return null;
  }
}

/** Apply a list of commands in order. Used twice: once to preview the labels, once to commit. */
export function runCommands(s: State, cmds: Command[]): { s: State; labels: string[] } {
  const labels: string[] = [];
  for (const c of (Array.isArray(cmds) ? cmds : []).slice(0, 40)) {
    const r = c && typeof c === 'object' ? runCommand(s, c) : null;
    if (r) {
      s = r.s;
      labels.push(r.label);
    }
  }
  return { s, labels };
}

// ---------- money ----------
const cents = (v: unknown) => Math.min(1e7, Math.max(0, Math.round((Number(v) || 0) * 100) / 100));
export const fmtMoney = (s: State, n: number) => `${n < 0 ? '−' : ''}${s.money.symbol}${Math.abs(n).toFixed(2).replace(/\.00$/, '')}`;

/** An amount of 0 is allowed: it records a no-spend day, which still counts as logged. `day` is for a bill dated earlier. */
export function addExpense(s: State, amount: number, category: string, note = '', day = s.day): State {
  const cat = SPEND_CATEGORIES.find((c) => c.toLowerCase() === category.trim().toLowerCase()) ?? 'Other';
  const on = isDay(day) && day <= s.day && day >= addDays(s.day, -60) ? day : s.day;
  return resync({ ...s, spend: [...s.spend, { id: newId(), day: on, amount: cents(amount), category: cat, note: short(note) }] });
}

export const deleteExpense = (s: State, id: string): State => dropAuto({ ...s, spend: s.spend.filter((e) => e.id !== id) });

export const setBudget = (s: State, budget: number, symbol: string): State => ({
  ...s,
  money: { ...s.money, budget: cents(budget), symbol: symbol.trim().slice(0, 3) || '$' },
});

/** What the plan leaves to spend in a month: income − fixed bills − savings. Never below zero. */
export const spendable = (income: number, save: number, fixed: { amount: number }[]) =>
  Math.max(0, cents(cents(income) - cents(save) - fixed.reduce((n, f) => n + cents(f.amount), 0)));

/** The money plan: income, savings, fixed bills and category limits. With an income the monthly budget is worked out, not typed. */
export function setMoneyPlan(
  s: State,
  p: { income: number; save: number; fixed: { name: string; amount: number; day: number }[]; limits: Record<string, number> },
): State {
  const fixed = p.fixed
    .map((f) => ({ id: newId(), name: short(f.name), amount: cents(f.amount), day: clamp(f.day, 1, 31, 1) }))
    .filter((f) => f.name && f.amount > 0)
    .slice(0, 30);
  const limits = Object.fromEntries(SPEND_CATEGORIES.map((c) => [c, cents(p.limits?.[c])] as const).filter(([, v]) => v > 0));
  const income = cents(p.income);
  const save = cents(p.save);
  return { ...s, money: { ...s.money, income, save, fixed, limits, budget: income ? spendable(income, save, fixed) : s.money.budget } };
}

/** Fixed bills in the order they come due. A bill dated the 31st falls on the last day of a shorter month. */
export function upcomingFixed(s: State) {
  const d = parseDay(s.day);
  const on = (monthsAhead: number, day: number) => {
    const last = new Date(d.getFullYear(), d.getMonth() + monthsAhead + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + monthsAhead, Math.min(day, last));
  };
  return s.money.fixed
    .map((f) => ({ ...f, inDays: Math.round(((on(0, f.day) < d ? on(1, f.day) : on(0, f.day)).getTime() - d.getTime()) / 864e5) }))
    .sort((a, b) => a.inDays - b.inDays);
}

export const setReview = (s: State, text: string, cuts: string[]): State => ({
  ...s,
  money: { ...s.money, review: { day: s.day, text: String(text ?? '').trim().slice(0, 600), cuts: (Array.isArray(cuts) ? cuts : []).map((c) => String(c).trim().slice(0, 200)).filter(Boolean).slice(0, 3) } },
});

// ---------- email ----------
/** Store what a mail check found. Bills and tasks wait as proposals until the user takes or drops each one. */
export function setMail(s: State, readIds: string[], bills: Partial<MailBill>[], todos: Partial<MailTodo>[]): State {
  const newBills = (Array.isArray(bills) ? bills : [])
    .map((b) => ({ id: newId(), total: cents(b?.total), category: String(b?.category ?? ''), note: short(b?.note), day: isDay(b?.day) ? b.day : s.day }))
    .filter((b) => b.total > 0);
  const newTodos = (Array.isArray(todos) ? todos : [])
    .map((t) => ({ id: newId(), title: short(t?.title), difficulty: clamp(t?.difficulty, 0, 2, 0), due: isDay(t?.due) ? t.due : undefined }))
    .filter((t) => t.title);
  return {
    ...s,
    mail: { seen: [...s.mail.seen, ...readIds].slice(-400), bills: [...s.mail.bills, ...newBills].slice(-30), todos: [...s.mail.todos, ...newTodos].slice(-30) },
  };
}
export const dropMail = (s: State, id: string): State => ({
  ...s,
  mail: { ...s.mail, bills: s.mail.bills.filter((b) => b.id !== id), todos: s.mail.todos.filter((t) => t.id !== id) },
});
export function takeMailBill(s: State, id: string): State {
  const b = s.mail.bills.find((x) => x.id === id);
  return b ? dropMail(addExpense(s, b.total, b.category, b.note, b.day), id) : s;
}
export function takeMailTodo(s: State, id: string): State {
  const t = s.mail.todos.find((x) => x.id === id);
  return t ? dropMail(addTodo(s, t.title, t.difficulty, t.due), id) : s;
}

/** This calendar month: spent, left, and what that leaves per day. `allowance` is today's share before today's spending. */
export function spendSummary(s: State) {
  const sum = (rows: Expense[]) => cents(rows.reduce((n, e) => n + e.amount, 0));
  const rows = s.spend.filter((e) => e.day.slice(0, 7) === s.day.slice(0, 7));
  const spent = sum(rows);
  const today = sum(rows.filter((e) => e.day === s.day));
  const d = parseDay(s.day);
  const daysLeft = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1; // counts today
  const budget = s.money.budget;
  const allowance = budget ? cents((budget - (spent - today)) / daysLeft) : 0;
  const byCategory = SPEND_CATEGORIES.map((category) => ({ category, amount: sum(rows.filter((e) => e.category === category)), limit: s.money.limits[category] ?? 0 }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  return { spent, today, budget, left: Math.round((budget - spent) * 100) / 100, daysLeft, allowance, byCategory };
}

// ---------- meal plan and groceries ----------
/** Replace the plan from today on, and the grocery items the last plan added. Items typed by hand stay. */
export function setPlan(
  s: State,
  meals: (Partial<Macros> & { name: string; dayOffset: number; meal: number })[],
  groceries: { name: string; qty?: string }[],
): State {
  const plan = meals
    .filter((m) => short(m.name))
    .slice(0, 60)
    .map((m) => ({
      id: newId(),
      day: addDays(s.day, clamp(m.dayOffset, 0, 13, 0)),
      meal: clamp(m.meal, 0, 3, 3),
      name: short(m.name),
      kcal: whole(m.kcal),
      protein: whole(m.protein),
      carbs: whole(m.carbs),
      fat: whole(m.fat),
    }));
  const list = groceries
    .filter((g) => short(g.name))
    .slice(0, 80)
    .map((g) => ({ id: newId(), name: short(g.name), qty: short(g.qty).slice(0, 24), got: false, planned: true }));
  return { ...s, plan, groceries: [...s.groceries.filter((g) => !g.planned), ...list] };
}

/** "Ate it": the planned meal goes into today's food log with its numbers. */
export function eatPlanned(s: State, id: string): State {
  const p = s.plan.find((x) => x.id === id && !x.eaten);
  if (!p) return s;
  return addFood({ ...s, plan: s.plan.map((x) => (x.id === id ? { ...x, eaten: true } : x)) }, p.meal, [p]);
}

export const deletePlanned = (s: State, id: string): State => ({ ...s, plan: s.plan.filter((p) => p.id !== id) });

export function addGrocery(s: State, name: string, qty = ''): State {
  if (!short(name)) return s;
  return { ...s, groceries: [...s.groceries, { id: newId(), name: short(name), qty: short(qty).slice(0, 24), got: false }] };
}
export const toggleGrocery = (s: State, id: string): State => ({ ...s, groceries: s.groceries.map((g) => (g.id === id ? { ...g, got: !g.got } : g)) });
export const clearGot = (s: State): State => ({ ...s, groceries: s.groceries.filter((g) => !g.got) });

// ---------- level insights ----------
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** What the closed days say about levelling. Today is left out: it is not finished yet. */
export function insights(s: State) {
  const past = s.history.filter((h) => h.total > 0);
  const last = past.slice(-7);
  const avg = (rows: DayRecord[]) => (rows.length ? Math.round(rows.reduce((n, h) => n + h.xp, 0) / rows.length) : 0);
  const pace = avg(last);
  const before = avg(past.slice(-14, -7));
  const lv = levelFor(s.xp);
  const toLevel = lv.need - lv.into;
  const rank = nextRank(lv.level);
  let toRank = toLevel;
  for (let l = lv.level + 1; rank && l < rank.min; l++) toRank += xpNeed(l);
  const eta = (xp: number) => (pace > 0 ? Math.ceil(xp / pace) : undefined);
  // ponytail: a weekday needs 2 samples to count, so best and worst stay empty for the first two weeks
  const weekdays = DAY_NAME.map((name, d) => {
    const rows = past.filter((h) => parseDay(h.day).getDay() === d);
    return { name, n: rows.length, rate: rows.reduce((n, h) => n + h.done, 0) / (rows.reduce((n, h) => n + h.total, 0) || 1) };
  })
    .filter((w) => w.n >= 2)
    .sort((a, b) => b.rate - a.rate);
  const worst = weekdays[weekdays.length - 1];
  const uneven = weekdays.length > 1 && weekdays[0].rate > worst.rate;
  const areas = s.areas.map((a) => ({ stat: a.stat, name: a.name, value: s.stats[a.id] ?? 0 })).sort((a, b) => b.value - a.value);
  const last_ = areas[areas.length - 1];
  return {
    days: past.length,
    pace, // XP a day over the last 7 closed days
    change: before > 0 ? Math.round(((pace - before) / before) * 100) : undefined, // percent, against the 7 days before those
    toLevel,
    levelIn: eta(toLevel), // days at this pace
    rank,
    toRank,
    rankIn: rank ? eta(toRank) : undefined,
    cleared: last.filter((h) => passed(h.done, h.total)).length,
    of: last.length,
    bestDay: uneven ? weekdays[0] : undefined,
    worstDay: uneven ? worst : undefined,
    strong: areas[0] as (typeof areas)[number] | undefined,
    weak: areas.length > 1 && areas[0].value > last_.value ? last_ : undefined,
  };
}

// ---------- day rollover ----------
// Progressive overload. Three hits raise the target one step. Beating it by 20% raises it the next day.
// One miss takes a hit back, so an off day slows progress without wiping it. Two misses in a row lower the target 10%.
// `hitRun` counts hits since the target last moved (they need not be in a row); `missRun` counts misses in a row.
// ponytail: floored at half of the target the user set and capped at 3x (10x for training, where the point is to keep climbing);
// editing the target re-bases both. Per-quest caps if these two ever feel wrong.
export const HITS_TO_GROW = 3;
export const BEAT_BY = 1.2;
/** One step up: 5% of the target, at least 1. Small enough to manage every few days for months. */
export const growStep = (target: number) => Math.max(1, Math.round(target * 0.05));
function adapt(q: Quest, amount: number): Quest {
  if (amount >= q.target) {
    const hitRun = q.hitRun + 1;
    if (hitRun < HITS_TO_GROW && amount < q.target * BEAT_BY) return { ...q, hitRun, missRun: 0 };
    const cap = q.baseTarget * (q.areaId === 'training' ? 10 : 3);
    return { ...q, hitRun: 0, missRun: 0, target: Math.max(q.target, Math.min(cap, q.target + growStep(q.target))) };
  }
  const missRun = q.missRun + 1;
  if (missRun < 2) return { ...q, missRun, hitRun: Math.max(0, q.hitRun - 1) };
  const floor = Math.max(1, Math.ceil(q.baseTarget / 2));
  return { ...q, missRun: 0, hitRun: 0, target: Math.max(floor, Math.min(q.target - 1, Math.round(q.target * 0.9))) };
}

function closeDay(s: State): State {
  const day = s.day;
  const qs = questsFor(s, day);
  const core = qs.filter((q) => !q.optional);
  const done = core.filter((q) => isDone(s, q)).length;
  const total = core.length;
  const keepFrom = addDays(day, -90);
  const kept = qs
    .filter((q) => !q.penaltyDay && (q.target > 1 || !!q.unit) && (s.progress[q.id] ?? 0) > 0)
    .map((q) => ({ day, questId: q.id, title: q.title, amount: s.progress[q.id], unit: q.unit }));
  const cleared = passed(done, total); // enough of the day, not every last quest
  const streak = total === 0 ? s.streak : cleared ? s.streak + 1 : 0;
  const missRun = total === 0 ? s.missRun : cleared ? 0 : s.missRun + 1;
  const scheduled = new Set(qs.map((q) => q.id));
  const next = addDays(day, 1);
  const quests = s.quests
    .filter((q) => !q.penaltyDay || q.penaltyDay > day)
    .map((q) => (scheduled.has(q.id) && q.adaptive ? adapt(q, s.progress[q.id] ?? 0) : q));
  if (total > 0 && !cleared && s.areas.length) {
    const area = s.areas.find((a) => a.id === 'training') ?? s.areas[0];
    quests.push(quest(area.id, 'Penalty: squats', 10, 10 + levelFor(s.xp).level, 'reps', { penaltyDay: next }));
  }
  return {
    ...s,
    day: next,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    quests,
    progress: {},
    awarded: {},
    bonus: 0,
    dayXp: 0,
    records: [...s.records, ...kept].slice(-4000),
    food: s.food.filter((f) => f.day >= keepFrom),
    spend: s.spend.filter((e) => e.day >= keepFrom),
    plan: s.plan.filter((p) => p.day >= next),
    sleep: Object.fromEntries(Object.entries(s.sleep).filter(([d]) => d >= keepFrom)),
    missRun,
    study: s.study && qs.some((q) => q.id === s.study!.questId && isDone(s, q)) ? { ...s.study, at: s.study.at + 1 } : s.study,
    locked: s.privileges.slice(0, missRun).map((p) => p.id),
    broken: [],
    attempts: {},
    todos: s.todos.filter((t) => !t.doneOn),
    history: [...s.history, { day, done, total, xp: s.dayXp }].slice(-120),
  };
}

/** Close every day between the saved day and today. Safe to call any time. */
export function rollover(s: State, today: string): State {
  if (today <= s.day) return s; // also covers the clock moving backwards
  let n = closeDay(s);
  // ponytail: after a very long absence only the last 30 days are replayed
  if (n.day < addDays(today, -30)) n = { ...n, day: addDays(today, -30) };
  while (n.day < today) n = closeDay(n);
  return n;
}
