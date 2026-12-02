// All game rules live here. Pure functions: no React, no storage, no clock (the day is passed in).

export type Area = { id: string; name: string; stat: string; color: string };

export type Auto = 'todos' | 'breakfast' | 'lunch' | 'dinner' | 'protein' | 'kcal' | 'sleep';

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

export type Todo = { id: string; title: string; difficulty: number; createdOn: string; doneOn?: string; xp?: number };
export type LogEntry = { id: string; title: string; areaId: string; day: string; xp: number; lockId?: string };
export type DayRecord = { day: string; done: number; total: number; xp: number };
export type Profile = { sex: 'm' | 'f'; age: number; heightCm: number; weightKg: number; activity: number; goal: 'bulk' | 'cut' | 'keep' };
export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type FoodEntry = Macros & { id: string; day: string; meal: number; name: string };
export type Favorite = Macros & { name: string };
export type SleepRecord = { hours: number; performance?: number; recovery?: number; source: 'whoop' | 'manual' };
export type RecordEntry = { day: string; questId: string; title: string; amount: number; unit: string };
export type Privilege = { id: string; title: string };
export type Settings = { reminders: boolean; askedReminders: boolean; morningHour: number; eveningHour: number };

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
  missRun: number; // missed days in a row
  settings: Settings;
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const TODO_XP = [15, 30, 60];
export const LOG_XP = [10, 20, 40];
export const EFFORT = ['Easy', 'Medium', 'Hard'];
export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const ACTIVITY = ['Mostly sitting', 'Lightly active', 'Active', 'Very active'];
export const CLEAR_BONUS = 50;
export const BREAK_XP = 50; // XP lost for using a locked privilege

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
      quest('mind', 'Study or skill work', 20, 30, 'min', { adaptive: true }),
      quest('money', "Log today's spending", 5, 1, '', { optional: true }),
      quest('money', 'Weekly budget review', 15, 1, '', { optional: true, days: [0] }),
      quest('discipline', 'Sleep 7+ hours', 20, 7, 'hours', { auto: 'sleep' }),
      quest('discipline', 'Up on time', 15),
      quest('discipline', 'No phone for first 30 min', 15),
      quest('discipline', 'In bed on time', 15),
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
    missRun: 0,
    settings: { reminders: false, askedReminders: false, morningHour: 8, eveningHour: 20 },
  };
}

/** Turn whatever was in storage into a valid, up-to-date State. */
export function hydrate(raw: unknown, today: string): State {
  const base = initial(today);
  if (!raw || typeof raw !== 'object' || (raw as State).v !== 1 || !Array.isArray((raw as State).quests)) return base;
  const r = raw as State;
  return rollover({ ...base, ...r, settings: { ...base.settings, ...r.settings } }, today);
}

// ---------- queries ----------
export const questsFor = (s: State, day = s.day) => {
  const wd = parseDay(day).getDay();
  return s.quests.filter((q) => (q.penaltyDay ? q.penaltyDay === day : q.days.includes(wd)));
};
/** The quests that decide whether a day is cleared. Bonus quests are left out. */
export const coreFor = (s: State, day = s.day) => questsFor(s, day).filter((q) => !q.optional);
export const isDone = (s: State, q: Quest) => (s.progress[q.id] ?? 0) >= q.target;
export const remaining = (s: State) => coreFor(s).filter((q) => !isDone(s, q)).length;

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

/** Progress that comes from other data. `undefined` means there is no data, so the quest can be ticked by hand. */
export function autoValue(s: State, q: Quest): number | undefined {
  switch (q.auto) {
    case 'todos':
      return s.todos.filter((t) => t.doneOn === s.day).length;
    case 'breakfast':
    case 'lunch':
    case 'dinner':
      return s.food.some((f) => f.day === s.day && MEALS[f.meal].toLowerCase() === q.auto) ? q.target : undefined;
    case 'protein':
      return Math.round(foodTotals(s).protein);
    case 'kcal':
      return Math.round(foodTotals(s).kcal);
    case 'sleep':
      return s.sleep[s.day] ? Math.round(s.sleep[s.day].hours * 10) / 10 : undefined;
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
export function addTodo(s: State, title: string, difficulty: number): State {
  if (!title.trim()) return s;
  return { ...s, todos: [...s.todos, { id: newId(), title: title.trim(), difficulty, createdOn: s.day }] };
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

// ---------- day rollover ----------
// A full week of hits raises the target 10%. Two misses in a row lower it 10%.
// ponytail: capped at 3x and floored at half of the target the user set; editing the target re-bases it.
export const HITS_TO_GROW = 7;
function adapt(q: Quest, hit: boolean): Quest {
  if (hit) {
    const hitRun = q.hitRun + 1;
    if (hitRun < HITS_TO_GROW) return { ...q, hitRun, missRun: 0 };
    const grown = Math.max(q.target + 1, Math.round(q.target * 1.1));
    return { ...q, hitRun: 0, missRun: 0, target: Math.max(q.target, Math.min(q.baseTarget * 3, grown)) };
  }
  const missRun = q.missRun + 1;
  if (missRun < 2) return { ...q, missRun, hitRun: 0 };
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
  const cleared = total > 0 && done === total;
  const streak = total === 0 ? s.streak : cleared ? s.streak + 1 : 0;
  const missRun = total === 0 ? s.missRun : cleared ? 0 : s.missRun + 1;
  const scheduled = new Set(qs.map((q) => q.id));
  const next = addDays(day, 1);
  const quests = s.quests
    .filter((q) => !q.penaltyDay || q.penaltyDay > day)
    .map((q) => (scheduled.has(q.id) && q.adaptive ? adapt(q, isDone(s, q)) : q));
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
    sleep: Object.fromEntries(Object.entries(s.sleep).filter(([d]) => d >= keepFrom)),
    missRun,
    locked: s.privileges.slice(0, missRun).map((p) => p.id),
    broken: [],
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
