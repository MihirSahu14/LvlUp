// All game rules live here. Pure functions: no React, no storage, no clock (the day is passed in).

export type Area = { id: string; name: string; stat: string; color: string };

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
  auto?: 'todos'; // progress follows tasks completed today
  penaltyDay?: string; // exists for this one day only
};

export type Todo = { id: string; title: string; difficulty: number; createdOn: string; doneOn?: string; xp?: number };
export type LogEntry = { id: string; title: string; areaId: string; day: string; xp: number };
export type DayRecord = { day: string; done: number; total: number; xp: number };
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
  settings: Settings;
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const TODO_XP = [15, 30, 60];
export const LOG_XP = [10, 20, 40];
export const EFFORT = ['Easy', 'Medium', 'Hard'];
export const CLEAR_BONUS = 50;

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
export const xpNeed = (level: number) => 100 + (level - 1) * 40;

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
  { rank: 'E', min: 1, title: 'Rookie', color: '#8B8FA3' },
  { rank: 'D', min: 10, title: 'Striver', color: '#5BD68A' },
  { rank: 'C', min: 20, title: 'Challenger', color: '#5AA9FF' },
  { rank: 'B', min: 35, title: 'Veteran', color: '#B48CFF' },
  { rank: 'A', min: 50, title: 'Elite', color: '#FF8A3D' },
  { rank: 'S', min: 70, title: 'Legend', color: '#FFD24A' },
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
      { id: 'meals', name: 'Meals', stat: 'Vitality', color: '#5BD68A' },
      { id: 'tasks', name: 'Tasks', stat: 'Focus', color: '#5AA9FF' },
      { id: 'home', name: 'Home', stat: 'Order', color: '#2DD4BF' },
      { id: 'training', name: 'Training', stat: 'Strength', color: '#FF6B5E' },
      { id: 'discipline', name: 'Discipline', stat: 'Willpower', color: '#B48CFF' },
    ],
    quests: [
      quest('meals', 'Breakfast', 10),
      quest('meals', 'Lunch', 10),
      quest('meals', 'Dinner', 10),
      quest('meals', 'Water', 15, 8, 'glasses', { tally: true }),
      quest('tasks', 'Clear tasks', 15, 2, 'tasks', { auto: 'todos', adaptive: true }),
      quest('home', '10-minute tidy', 10),
      quest('home', 'Dishes done', 10),
      quest('training', 'Push-ups', 15, 10, 'reps', { adaptive: true }),
      quest('training', 'Squats', 15, 15, 'reps', { adaptive: true }),
      quest('training', 'Plank', 15, 30, 'sec', { adaptive: true }),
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
export const isDone = (s: State, q: Quest) => (s.progress[q.id] ?? 0) >= q.target;
export const remaining = (s: State) => questsFor(s).filter((q) => !isDone(s, q)).length;

// ---------- XP ----------
function gain(s: State, areaId: string, xp: number, stat: number): State {
  return {
    ...s,
    xp: Math.max(0, s.xp + xp),
    dayXp: Math.max(0, s.dayXp + xp),
    stats: { ...s.stats, [areaId]: Math.max(0, (s.stats[areaId] ?? 0) + stat) },
  };
}

function settleBonus(s: State): State {
  const qs = questsFor(s);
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
  const value = Math.max(0, Math.min(q.target, amount));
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
  if (!q || q.auto) return s;
  const cur = s.progress[questId] ?? 0;
  if (isStepper(q)) return setProgress(s, questId, cur >= q.target ? 0 : cur + 1);
  return setProgress(s, questId, cur >= q.target ? 0 : q.target);
}

// Re-check every quest after an edit so XP and the bonus stay consistent.
function resync(s: State): State {
  let n = s;
  for (const q of questsFor(n)) {
    const value = q.auto === 'todos' ? n.todos.filter((t) => t.doneOn === n.day).length : n.progress[q.id] ?? 0;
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
    adaptive: !!q.adaptive && target > 1,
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
  const n = gain(s, l.areaId, -l.xp, -1);
  n.logs = s.logs.filter((x) => x.id !== id);
  return n;
}

/** Something logged on 3+ separate days in the last two weeks that is not a quest yet. */
export function suggestion(s: State): { title: string; areaId: string } | null {
  const since = addDays(s.day, -14);
  const taken = new Set([...s.quests.map((q) => q.title.toLowerCase()), ...s.dismissed]);
  const days = new Map<string, Set<string>>();
  for (const l of s.logs) {
    const key = l.title.toLowerCase();
    if (l.day < since || taken.has(key)) continue;
    if (!days.has(key)) days.set(key, new Set());
    days.get(key)!.add(l.day);
    if (days.get(key)!.size >= 3) return { title: l.title, areaId: l.areaId };
  }
  return null;
}

export const dismissSuggestion = (s: State, title: string): State => ({ ...s, dismissed: [...s.dismissed, title.toLowerCase()] });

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
  const done = qs.filter((q) => isDone(s, q)).length;
  const total = qs.length;
  const cleared = total > 0 && done === total;
  const streak = total === 0 ? s.streak : cleared ? s.streak + 1 : 0;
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
