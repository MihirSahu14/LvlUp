import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from './game.ts';

const D = '2026-12-01'; // a Tuesday
const fresh = () => g.initial(D);
const byTitle = (s: g.State, t: string) => s.quests.find((q) => q.title === t)!;
const clearAll = (s: g.State) => {
  for (const q of g.questsFor(s)) {
    if (q.auto === 'todos') {
      while (s.todos.filter((t) => t.doneOn === s.day).length < q.target) {
        s = g.addTodo(s, `task ${s.todos.length}`, 0);
        s = g.toggleTodo(s, s.todos.at(-1)!.id);
      }
    } else if (q.auto === 'protein') s = g.addFood(s, 3, [{ name: 'shake', protein: q.target, kcal: 100 }]);
    else if (q.auto === 'kcal') continue;
    else s = g.setProgress(s, q.id, q.target);
  }
  return s;
};
const N = g.initial(D).quests.length;

test('levels: thresholds and ranks', () => {
  assert.deepEqual(g.levelFor(0), { level: 1, into: 0, need: 100 });
  assert.equal(g.levelFor(99).level, 1);
  assert.equal(g.levelFor(100).level, 2);
  assert.deepEqual(g.levelFor(100 + 127 + 5), { level: 3, into: 5, need: 154 });
  assert.equal(g.levelFor(70_241).level, 69);
  assert.equal(g.levelFor(70_242).level, 70); // rank S
  assert.equal(g.rankFor(1).rank, 'E');
  assert.equal(g.rankFor(10).rank, 'D');
  assert.equal(g.rankFor(69).rank, 'A');
  assert.equal(g.rankFor(200).rank, 'S');
  assert.equal(g.nextRank(70), undefined);
});

test('dates: addDays crosses months, years and DST', () => {
  assert.equal(g.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(g.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(g.addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(g.addDays('2026-11-01', 1), '2026-11-02');
});

test('completing a quest pays XP and a stat point, undo takes back exactly that', () => {
  const s0 = fresh();
  const q = byTitle(s0, 'Breakfast');
  const s1 = g.tapQuest(s0, q.id);
  assert.equal(s1.xp, 10);
  assert.equal(s1.stats.meals, 1);
  const s2 = g.tapQuest(s1, q.id);
  assert.equal(s2.xp, 0);
  assert.equal(s2.stats.meals, 0);
  assert.deepEqual(s2.awarded, {});
});

test('undo returns the XP that was paid even if the multiplier changed since', () => {
  let s = { ...fresh(), streak: 10 };
  const q = byTitle(s, 'Breakfast');
  s = g.tapQuest(s, q.id);
  assert.equal(s.xp, 12);
  s = g.tapQuest({ ...s, streak: 0 }, q.id);
  assert.equal(s.xp, 0);
});

test('tallies step by one and only pay at the target, other counts complete in one tap', () => {
  let s = fresh();
  const w = byTitle(s, 'Water');
  for (let i = 0; i < 7; i++) s = g.tapQuest(s, w.id);
  assert.equal(s.progress[w.id], 7);
  assert.equal(s.xp, 0);
  s = g.tapQuest(s, w.id);
  assert.equal(s.xp, 15);
  s = g.tapQuest(s, w.id); // tapping a full counter resets it
  assert.equal(s.progress[w.id], 0);
  assert.equal(s.xp, 0);
  const p = byTitle(s, 'Push-ups');
  s = g.tapQuest(s, p.id);
  assert.equal(s.progress[p.id], 10);
  assert.equal(s.xp, 15);
});

test('tasks pay by difficulty and drive the Clear tasks quest', () => {
  let s = fresh();
  const auto = byTitle(s, 'Clear tasks');
  s = g.addTodo(s, 'Pay rent', 2);
  s = g.addTodo(s, 'Email', 0);
  s = g.toggleTodo(s, s.todos[0].id);
  assert.equal(s.xp, 60);
  assert.equal(s.progress[auto.id], 1);
  s = g.toggleTodo(s, s.todos[1].id);
  assert.equal(s.xp, 60 + 15 + 15); // both tasks + the quest itself
  s = g.toggleTodo(s, s.todos[1].id);
  assert.equal(s.xp, 60);
  assert.equal(s.progress[auto.id], 1);
  assert.equal(g.tapQuest(s, auto.id), s); // cannot be ticked by hand
});

test('all clear pays the bonus once and undo removes it', () => {
  let s = clearAll(fresh());
  assert.equal(g.remaining(s), 0);
  assert.equal(s.bonus, 50);
  const full = s.xp;
  const q = byTitle(s, 'Lunch');
  s = g.tapQuest(s, q.id);
  assert.equal(s.bonus, 0);
  assert.equal(s.xp, full - 50 - 10);
  s = g.tapQuest(s, q.id);
  assert.equal(s.xp, full);
});

test('rollover: a cleared day grows the streak, no penalty', () => {
  const s = g.rollover(clearAll(fresh()), g.addDays(D, 1));
  assert.equal(s.streak, 1);
  assert.equal(s.bestStreak, 1);
  assert.deepEqual(s.progress, {});
  assert.equal(s.todos.length, 0);
  assert.equal(s.history.at(-1)!.done, s.history.at(-1)!.total);
  assert.ok(!s.quests.some((q) => q.penaltyDay));
  assert.ok(s.xp > 0);
});

test('rollover: a missed day resets the streak and adds a one-day penalty', () => {
  let s = { ...fresh(), streak: 5, bestStreak: 5 };
  s = g.addTodo(s, 'carry me over', 1);
  s = g.rollover(s, g.addDays(D, 1));
  assert.equal(s.streak, 0);
  assert.equal(s.bestStreak, 5);
  assert.equal(s.todos.length, 1);
  const p = s.quests.filter((q) => q.penaltyDay);
  assert.equal(p.length, 1);
  assert.equal(p[0].penaltyDay, s.day);
  assert.ok(g.questsFor(s).includes(p[0]));
  // clear the penalty day: the penalty goes away
  s = g.rollover(clearAll(s), g.addDays(D, 2));
  assert.equal(s.streak, 1);
  assert.ok(!s.quests.some((q) => q.penaltyDay));
});

test('rollover: several days away records each day and leaves one penalty', () => {
  const s = g.rollover(fresh(), g.addDays(D, 5));
  assert.equal(s.day, g.addDays(D, 5));
  assert.equal(s.history.length, 5);
  assert.equal(s.quests.filter((q) => q.penaltyDay).length, 1);
  assert.equal(s.quests.find((q) => q.penaltyDay)!.penaltyDay, s.day);
});

test('rollover: a year away is capped and the clock going backwards is ignored', () => {
  const s = g.rollover(fresh(), g.addDays(D, 400));
  assert.equal(s.day, g.addDays(D, 400));
  assert.ok(s.history.length <= 31);
  assert.equal(g.rollover(s, D), s);
});

test('adaptive targets: 3 hits step up, beating it steps up at once, a miss costs one hit, 2 misses step down', () => {
  let s = fresh();
  const id = byTitle(s, 'Push-ups').id;
  const study = byTitle(s, 'Study or skill work').id;
  const target = (q = id) => s.quests.find((x) => x.id === q)!.target;
  let day = D;
  const next = () => (s = g.rollover(s, (day = g.addDays(day, 1))));
  const hitDays = (n: number, q = id) => {
    for (let i = 0; i < n; i++) {
      s = g.setProgress(s, q, target(q));
      next();
    }
  };
  hitDays(2);
  assert.equal(target(), 10);
  hitDays(1);
  assert.equal(target(), 11); // third hit
  hitDays(2);
  next(); // one off day: a hit is taken back, the target stays
  assert.equal(target(), 11);
  hitDays(1);
  assert.equal(target(), 11); // 2 hits again, not 3
  hitDays(1);
  assert.equal(target(), 12);
  s = g.setProgress(s, id, 15); // 25% over the target
  next();
  assert.equal(target(), 13); // goes up the next day, no waiting
  next();
  assert.equal(target(), 13); // one miss changes nothing
  next();
  assert.equal(target(), 12); // two in a row: down 10%
  hitDays(3 * 200);
  assert.equal(target(), 100); // training climbs to 10x what the user set
  hitDays(3 * 60, study);
  assert.equal(target(study), 90); // everything else stops at 3x
  for (let i = 0; i < 3; i++) s = g.rollover(s, (day = g.addDays(day, 25)));
  assert.equal(target(), 5); // floored at half
  assert.equal(byTitle(s, 'Breakfast').target, 1); // check-offs never change
});

test('a day is kept at 80% of the required quests: no streak loss, no lock, no penalty, but no all-clear bonus', () => {
  const core = g.coreFor(fresh());
  const need = g.passMark(core.length);
  assert.ok(need < core.length); // there is room for a slip
  // Clear everything, then undo quests that can be untapped by hand.
  const undo = ['Shower', '10-minute tidy', 'Dishes done', 'No phone for first 30 min'];
  let s = clearAll({ ...fresh(), streak: 4 });
  const slips = core.length - need;
  for (const t of undo.slice(0, slips)) s = g.tapQuest(s, byTitle(s, t).id);
  assert.equal(g.remaining(s), 0); // exactly at the pass mark
  assert.equal(s.bonus, 0);
  let kept = g.rollover(s, g.addDays(D, 1));
  assert.equal(kept.streak, 5);
  assert.deepEqual(kept.locked, []);
  assert.ok(!kept.quests.some((q) => q.penaltyDay));
  // one more slip is one too many
  s = g.tapQuest(s, byTitle(s, undo[slips]).id);
  assert.equal(g.remaining(s), 1);
  kept = g.rollover(s, g.addDays(D, 1));
  assert.equal(kept.streak, 0);
  assert.equal(kept.locked.length, 1);
  assert.ok(kept.quests.some((q) => q.penaltyDay));
});

test('quests only show on their weekdays', () => {
  let s = fresh();
  s = g.saveQuest(s, { title: 'Long walk', areaId: 'training', days: [6] });
  assert.ok(!g.questsFor(s).some((q) => q.title === 'Long walk')); // Tuesday
  assert.ok(g.questsFor(s, '2026-12-05').some((q) => q.title === 'Long walk')); // Saturday
});

test('editing a quest keeps XP consistent', () => {
  let s = fresh();
  const q = byTitle(s, 'Push-ups');
  s = g.setProgress(s, q.id, 6);
  s = g.saveQuest(s, { ...q, target: 5 }); // lowering the target under progress completes it
  assert.equal(s.xp, 15);
  s = g.saveQuest(s, { ...byTitle(s, 'Push-ups'), target: 20 });
  assert.equal(s.xp, 0);
  s = g.setProgress(s, q.id, 20);
  s = g.deleteQuest(s, q.id); // deleting keeps what was earned
  assert.equal(s.xp, 15);
  assert.ok(!(q.id in s.progress));
});

test('deleting the last unfinished quest triggers the bonus', () => {
  let s = clearAll(fresh());
  s = g.saveQuest(s, { title: 'Extra', areaId: 'home' });
  assert.equal(s.bonus, 0);
  s = g.deleteQuest(s, byTitle(s, 'Extra').id);
  assert.equal(s.bonus, 50);
});

test('areas: delete removes its quests, tasks and the last area are protected', () => {
  let s = fresh();
  s = g.saveArea(s, { name: 'Study', stat: 'Mind', color: '#fff' });
  assert.equal(s.areas.length, 9);
  s = g.deleteArea(s, 'meals');
  assert.ok(!s.quests.some((q) => q.areaId === 'meals'));
  assert.equal(g.deleteArea(s, 'tasks'), s);
});

test('log anything pays XP, can be deleted, and suggests a quest after 3 days', () => {
  let s = fresh();
  s = g.logActivity(s, 'Read', 'discipline', 1);
  assert.equal(s.xp, 20);
  assert.equal(g.suggestion(s), null);
  s = g.deleteLog(s, s.logs[0].id);
  assert.equal(s.xp, 0);
  for (let i = 0; i < 3; i++) {
    s = g.logActivity(s, i ? 'read' : 'Read', 'discipline', 0);
    s = g.logActivity(s, 'Read', 'discipline', 0); // same day twice counts once
    if (i < 2) {
      assert.equal(g.suggestion(s), null);
      s = g.rollover(s, g.addDays(s.day, 1));
    }
  }
  assert.equal(g.suggestion(s)?.title.toLowerCase(), 'read');
  assert.equal(g.suggestion(g.dismissSuggestion(s, 'Read')), null);
  assert.equal(g.suggestion(g.saveQuest(s, { title: 'Read', areaId: 'discipline' })), null);
});

test('hydrate: bad data gives a fresh game, old saves roll forward and keep new settings', () => {
  assert.equal(g.hydrate(null, D).xp, 0);
  assert.equal(g.hydrate({ junk: true }, D).quests.length, N);
  const saved = JSON.parse(JSON.stringify({ ...g.tapQuest(fresh(), fresh().quests[0].id), settings: { reminders: true } }));
  saved.xp = 500;
  const s = g.hydrate(saved, g.addDays(D, 1));
  assert.equal(s.xp, 500);
  assert.equal(s.day, g.addDays(D, 1));
  assert.equal(s.settings.reminders, true);
  assert.equal(s.settings.eveningHour, 20);
});

test('a full week of perfect days: streak 7 and the multiplier applies', () => {
  let s = fresh();
  for (let i = 1; i <= 7; i++) s = g.rollover(clearAll(s), g.addDays(D, i));
  assert.equal(s.streak, 7);
  assert.equal(s.history.length, 7);
  assert.equal(g.tapQuest(s, byTitle(s, 'Breakfast').id).xp - s.xp, Math.round(10 * 1.14));
  assert.ok(s.history.every((h) => h.done === h.total));
  assert.equal(g.grade(13, 13), 'S');
  assert.equal(g.grade(0, 13), 'E');
});

test('privileges: each missed day in a row locks one more, a cleared day unlocks all', () => {
  let s = fresh();
  assert.equal(s.privileges.length, 4);
  assert.deepEqual(g.atStake(s).map((p) => p.title), ['Video games']);
  s = g.rollover(s, g.addDays(D, 1));
  assert.deepEqual(g.lockedPrivileges(s).map((p) => p.title), ['Video games']);
  assert.equal(g.atStake(s).length, 2);
  s = g.rollover(s, g.addDays(D, 2));
  assert.equal(s.locked.length, 2);
  s = g.rollover(s, g.addDays(D, 9));
  assert.equal(s.locked.length, 4); // never more than there are
  s = clearAll(s);
  assert.equal(s.locked.length, 4); // still locked for the rest of today
  s = g.rollover(s, g.addDays(D, 10));
  assert.deepEqual(s.locked, []);
  assert.equal(s.missRun, 0);
});

test('privileges: breaking a lock costs XP once, never below zero, and can be undone', () => {
  let s = g.rollover({ ...fresh(), xp: 120 }, g.addDays(D, 1));
  const id = s.locked[0];
  assert.equal(g.breakLock(s, s.privileges[3].id), s); // not locked: nothing happens
  s = g.breakLock(s, id);
  assert.equal(s.xp, 70);
  assert.equal(s.dayXp, 0);
  assert.equal(g.breakLock(s, id), s); // once a day
  assert.equal(g.suggestion(s), null);
  s = g.deleteLog(s, s.logs[0].id);
  assert.equal(s.xp, 120);
  assert.deepEqual(s.broken, []);
  s = g.breakLock({ ...s, xp: 20 }, id);
  assert.equal(s.xp, 0);
  assert.equal(s.logs[0].xp, -20);
});

test('privileges: reorder, add, delete', () => {
  let s = g.addPrivilege(fresh(), ' Dessert ');
  assert.equal(s.privileges.at(-1)!.title, 'Dessert');
  s = g.movePrivilegeUp(s, s.privileges[1].id);
  assert.equal(s.privileges[0].title, 'Social media');
  assert.equal(g.movePrivilegeUp(s, s.privileges[0].id), s);
  s = g.rollover(s, g.addDays(D, 1));
  assert.deepEqual(g.lockedPrivileges(s).map((p) => p.title), ['Social media']);
  s = g.deletePrivilege(s, s.locked[0]);
  assert.deepEqual(s.locked, []);
  assert.equal(s.privileges.length, 4);
});

test('hydrate: a save from before privileges existed gets the defaults', () => {
  const old = JSON.parse(JSON.stringify(fresh()));
  delete old.privileges;
  delete old.locked;
  delete old.broken;
  delete old.missRun;
  const s = g.hydrate(old, g.addDays(D, 1));
  assert.equal(s.privileges.length, 4);
  assert.equal(s.locked.length, 1);
});

test('bonus quests pay XP but are not needed to clear the day', () => {
  let s = clearAll(fresh());
  assert.ok(g.questsFor(s).some((q) => q.optional && !g.isDone(s, q)));
  assert.equal(g.remaining(s), 0);
  assert.equal(s.bonus, 50);
  const xp = s.xp;
  s = g.tapQuest(s, byTitle(s, 'Skincare').id); // un-tick a bonus quest
  assert.equal(s.xp, xp - 5);
  assert.equal(s.bonus, 50);
  const next = g.rollover(s, g.addDays(D, 1));
  assert.equal(next.streak, 1);
  assert.equal(next.history[0].total, g.coreFor(s).length);
});

test('food log: totals, meal quests complete themselves, protein quest follows the log', () => {
  let s = fresh();
  const breakfast = byTitle(s, 'Breakfast');
  const protein = byTitle(s, 'Protein');
  s = g.addFood(s, 0, [
    { name: 'Eggs', kcal: 210, protein: 18, carbs: 1, fat: 15 },
    { name: ' Toast ', kcal: 160.4, protein: 6 },
    { name: '  ', kcal: 999 },
  ]);
  assert.equal(s.food.length, 2);
  assert.deepEqual(g.foodTotals(s), { kcal: 370, protein: 24, carbs: 1, fat: 15 });
  assert.ok(g.isDone(s, breakfast));
  assert.equal(s.xp, 10);
  assert.equal(g.tapQuest(s, breakfast.id), s); // logged meals cannot be un-ticked by hand
  assert.equal(s.progress[protein.id], 24);
  s = g.addFood(s, 3, [{ name: 'Shake', kcal: 300, protein: 100 }]);
  assert.ok(g.isDone(s, protein));
  assert.equal(s.xp, 30);
  s = g.deleteFood(s, s.food.at(-1)!.id);
  assert.equal(s.xp, 10);
  s = g.deleteFood(s, s.food[0].id);
  s = g.deleteFood(s, s.food[0].id);
  assert.equal(s.xp, 0);
  s = g.tapQuest(s, breakfast.id); // nothing logged: a hand tick still works
  assert.equal(s.xp, 10);
});

test('profile sets calorie and protein targets on the quests', () => {
  const p: g.Profile = { sex: 'm', age: 25, heightCm: 180, weightKg: 75, activity: 1, goal: 'bulk' };
  const t = g.targetsFor(p);
  assert.equal(t.protein, 135);
  assert.equal(t.kcal, 2650); // BMR 1755 x 1.375 x 1.1 = 2654, rounded to 50
  assert.ok(g.targetsFor({ ...p, goal: 'cut' }).kcal < t.burn);
  const s = g.saveProfile(fresh(), p);
  assert.equal(byTitle(s, 'Protein').target, 135);
  assert.equal(byTitle(s, 'Calories').target, 2650);
});

test('favourites toggle by name', () => {
  const f = { name: 'Oats', kcal: 300, protein: 10, carbs: 50, fat: 6 };
  let s = g.toggleFavorite(fresh(), f);
  assert.equal(s.favorites.length, 1);
  s = g.toggleFavorite(s, { ...f, name: 'oats' });
  assert.equal(s.favorites.length, 0);
});

test('sleep: a record completes the quest, without one it is ticked by hand', () => {
  let s = fresh();
  const q = byTitle(s, 'Sleep 7+ hours');
  s = g.setSleep(s, s.day, { hours: 6.44, source: 'whoop' });
  assert.equal(s.progress[q.id], 6.4);
  assert.ok(!g.isDone(s, q));
  s = g.setSleep(s, s.day, { hours: 7.6, performance: 88, source: 'whoop' });
  assert.ok(g.isDone(s, q));
  assert.equal(g.tapQuest(s, q.id), s);
  s = g.setSleep(s, s.day, null);
  s = g.tapQuest(s, q.id);
  assert.ok(g.isDone(s, q));
});

test('quick edits: log sets past the target, nudge the target, and keep a record', () => {
  let s = fresh();
  const q = byTitle(s, 'Push-ups');
  s = g.logAmount(s, q.id, 6);
  assert.equal(s.xp, 0);
  s = g.logAmount(s, q.id, 8);
  assert.equal(s.progress[q.id], 14);
  assert.equal(s.xp, 15);
  s = g.adjustTarget(s, q.id, 5);
  assert.equal(byTitle(s, 'Push-ups').target, 15);
  assert.equal(s.xp, 0); // 14 of 15: no longer complete
  s = g.adjustTarget(s, q.id, -100);
  assert.equal(byTitle(s, 'Push-ups').target, 1);
  assert.equal(g.logAmount(s, byTitle(s, 'Clear tasks').id, 3), s);
  s = g.rollover(s, g.addDays(D, 1));
  assert.deepEqual(s.records.map((r) => [r.title, r.amount]), [['Push-ups', 14]]);
});

test('rollover drops food and sleep older than 90 days', () => {
  let s = g.addFood(fresh(), 0, [{ name: 'Eggs', kcal: 200 }]);
  s = g.setSleep(s, s.day, { hours: 8, source: 'manual' });
  s = g.rollover(s, g.addDays(D, 30));
  assert.equal(s.food.length, 1);
  for (let i = 0; i < 4; i++) s = g.rollover(s, g.addDays(s.day, 25));
  assert.equal(s.food.length, 0);
  assert.deepEqual(s.sleep, {});
});

test('milestones pay once at face value, undo takes it back, deleting keeps the XP', () => {
  let s = g.addMilestone(fresh(), '20 push-ups in one set', 9999);
  const m = s.milestones[0];
  assert.equal(m.xp, 500); // clamped
  s = g.toggleMilestone(s, m.id);
  assert.equal(s.xp, 500);
  assert.equal(s.milestones[0].doneOn, D);
  s = g.toggleMilestone(s, m.id);
  assert.equal(s.xp, 0);
  s = g.deleteMilestone(g.toggleMilestone(s, m.id), m.id);
  assert.deepEqual([s.xp, s.milestones.length], [500, 0]);
});

test('System commands: add, edit and delete are checked and clamped', () => {
  const s0 = fresh();
  const push = byTitle(s0, 'Push-ups');
  const { s, labels } = g.runCommands(s0, [
    { op: 'quest_add', title: 'Lunges', areaId: 'nope', target: 20, unit: 'reps', xp: 9999, days: [1, 3, 5, 9] },
    { op: 'quest_edit', id: push.id, target: 25 },
    { op: 'quest_edit', id: 'missing', target: 5 },
    { op: 'quest_delete', id: byTitle(s0, 'Protein').id }, // auto quests cannot be deleted
    { op: 'quest_delete', id: byTitle(s0, 'Shower').id },
    { op: 'task_add', title: 'Call the bank', difficulty: 7 },
    { op: 'milestone_add', title: 'Run 5 km', xp: 250 },
    { op: 'privilege_add', title: 'Video games' }, // already there
    { op: 'privilege_first', id: s0.privileges[2].id },
    { op: 'expense_add', amount: 12.5, category: 'eating out', title: 'lunch' },
    { op: 'budget_set', amount: 900 },
    { op: 'grocery_add', title: 'Eggs', unit: '12' },
    { op: 'nonsense' } as unknown as g.Command,
  ]);
  assert.equal(labels.length, 9);
  const lunges = byTitle(s, 'Lunges');
  assert.deepEqual([lunges.xp, lunges.areaId, lunges.days, lunges.target], [40, s0.areas[0].id, [1, 3, 5], 20]);
  assert.deepEqual([byTitle(s, 'Push-ups').target, byTitle(s, 'Push-ups').xp], [25, 15]);
  assert.ok(byTitle(s, 'Protein') && !byTitle(s, 'Shower'));
  assert.equal(s.todos[0].difficulty, 2);
  assert.equal(s.milestones[0].xp, 250);
  assert.equal(s.privileges.length, 4);
  assert.equal(s.privileges[0].title, 'Streaming and YouTube');
  assert.deepEqual([s.spend[0].amount, s.spend[0].category, s.money.budget, s.groceries[0].qty], [12.5, 'Eating out', 900, '12']);
  assert.equal(s.xp, 5); // nothing paid except the spending quest that the logged expense completed
  assert.equal(s0.quests.length, N); // input state untouched
  assert.deepEqual(g.runCommands(s0, 'junk' as unknown as g.Command[]).labels, []);
});

test('money: month totals, daily allowance and the spending quest', () => {
  let s = g.setBudget(fresh(), 310, ''); // December: 31 days, so 10 a day
  assert.equal(s.money.symbol, '$');
  assert.equal(g.spendSummary(s).allowance, 10);
  s = g.addExpense(s, 4, 'Groceries', 'milk');
  s = g.addExpense(s, 2.5, 'bogus');
  const q = byTitle(s, "Log today's spending");
  assert.ok(g.isDone(s, q));
  let m = g.spendSummary(s);
  assert.deepEqual([m.spent, m.today, m.left, m.allowance, m.daysLeft], [6.5, 6.5, 303.5, 10, 31]);
  assert.deepEqual(m.byCategory.map((c) => c.category), ['Groceries', 'Other']);
  s = g.rollover(s, g.addDays(D, 1));
  m = g.spendSummary(s);
  assert.deepEqual([m.today, m.spent, m.allowance], [0, 6.5, 10.12]); // 303.5 over the 30 days left
  s = g.addExpense(s, 0, 'Other', 'No spending'); // a no-spend day still counts as logged
  assert.ok(g.isDone(s, q));
  s = g.deleteExpense(s, s.spend.at(-1)!.id);
  assert.ok(!g.isDone(s, q));
  assert.equal(g.spendSummary(g.rollover(s, '2027-01-02')).spent, 0); // new month
});

test('old saves gain the new fields and the spending quest is wired up', () => {
  const old = JSON.parse(JSON.stringify(fresh()));
  for (const k of ['milestones', 'spend', 'money', 'plan', 'groceries']) delete old[k];
  old.quests.find((q: g.Quest) => q.title === "Log today's spending").auto = undefined;
  const s = g.hydrate(old, D);
  assert.deepEqual([s.milestones, s.spend, s.plan, s.groceries, s.money.symbol], [[], [], [], [], '$']);
  assert.equal(byTitle(s, "Log today's spending").auto, 'spend');
});

test('meal plan: replaces itself, feeds the food log, keeps hand-typed groceries', () => {
  let s = g.addGrocery(fresh(), 'Soap');
  const meals = [
    { dayOffset: 0, meal: 0, name: 'Oats and eggs', kcal: 520, protein: 32 },
    { dayOffset: 1, meal: 2, name: 'Chicken and rice', kcal: 700, protein: 55 },
    { dayOffset: 99, meal: 9, name: '' },
  ];
  s = g.setPlan(s, meals, [{ name: 'Oats', qty: '1 kg' }, { name: 'Eggs' }]);
  s = g.setPlan(s, meals, [{ name: 'Oats', qty: '1 kg' }]); // planning again does not pile up
  assert.deepEqual(s.groceries.map((x) => x.name), ['Soap', 'Oats']);
  assert.deepEqual(s.plan.map((p) => p.day), [D, g.addDays(D, 1)]);
  s = g.eatPlanned(s, s.plan[0].id);
  s = g.eatPlanned(s, s.plan[0].id); // second tap does nothing
  assert.deepEqual([s.food.length, g.foodTotals(s).kcal, s.plan[0].eaten], [1, 520, true]);
  assert.ok(g.isDone(s, byTitle(s, 'Breakfast')));
  s = g.clearGot(g.toggleGrocery(s, s.groceries[0].id));
  assert.deepEqual(s.groceries.map((x) => x.name), ['Oats']);
  s = g.rollover(s, g.addDays(D, 1));
  assert.deepEqual(s.plan.map((p) => p.name), ['Chicken and rice']);
});

test('sleep schedule: bed and wake times decide their quests, midnight is handled, no times means tick by hand', () => {
  let s = fresh(); // in bed by 11:30 PM, up by 7:00 AM
  const bed = byTitle(s, 'In bed on time');
  const wake = byTitle(s, 'Up on time');
  assert.deepEqual(g.onTime(s), { bed: undefined, wake: undefined });
  assert.ok(g.isDone(g.tapQuest(s, wake.id), wake)); // no data: by hand
  s = g.setSleep(s, D, { hours: 7.5, bed: 23 * 60 + 10, wake: 6 * 60 + 50, source: 'whoop' });
  assert.ok(g.isDone(s, bed) && g.isDone(s, wake));
  s = g.setSleep(s, D, { hours: 6, bed: 40, wake: 7 * 60 + 20, source: 'whoop' }); // 12:40 AM, 7:20 AM
  assert.deepEqual(g.onTime(s), { bed: false, wake: false });
  assert.ok(!g.isDone(s, bed) && !g.isDone(s, wake));
  assert.equal(g.tapQuest(s, wake.id), s); // WHOOP says late: cannot be ticked anyway
  s = { ...s, settings: { ...s.settings, bedBy: 60 } }; // target 1:00 AM
  assert.equal(g.onTime(s).bed, true);
  assert.deepEqual([g.fmtTime(0), g.fmtTime(23 * 60 + 30), g.fmtTime(7 * 60 + 5)], ['12:00 AM', '11:30 PM', '7:05 AM']);
});

test('insights: pace, days to the next level and rank, best and worst weekday', () => {
  let s = fresh();
  assert.deepEqual([g.insights(s).days, g.insights(s).levelIn, g.insights(s).weak], [0, undefined, undefined]);
  // 14 closed days ending yesterday: 50 XP a day, then 100 XP a day. Sundays are only half done.
  const history = Array.from({ length: 14 }, (_, i) => {
    const day = g.addDays(D, i - 14);
    return { day, done: g.parseDay(day).getDay() === 0 ? 2 : 4, total: 4, xp: i < 7 ? 50 : 100 };
  });
  s = { ...s, history, xp: 60, stats: { ...s.stats, [s.areas[0].id]: 30 } };
  const i = g.insights(s);
  assert.deepEqual([i.days, i.pace, i.change, i.toLevel, i.levelIn], [14, 100, 100, 40, 1]);
  assert.deepEqual([i.rank?.rank, i.toRank, i.rankIn], ['D', 1812, 19]); // 40 + levels 2 to 9
  assert.deepEqual([i.cleared, i.of, i.bestDay?.name, i.worstDay?.name, i.worstDay?.rate], [6, 7, 'Monday', 'Sunday', 0.5]);
  assert.deepEqual([i.strong?.stat, i.strong?.value, i.weak?.value], [s.areas[0].stat, 30, 0]);
});

test('tavern: a drink counts toward calories, never ticks a meal quest, and is summed by night and week', () => {
  let s = fresh();
  const beer = g.DRINK_MENU[0];
  s = g.addFood(s, g.DRINKS, [beer]);
  s = g.rollover(s, g.addDays(D, 1));
  s = g.addDrinks(s, [{ ...beer, count: 2 }, g.DRINK_MENU[2], { name: 'Old fashioned', kcal: 180, carbs: 4 }]);
  assert.equal(g.foodTotals(s).kcal, 150 + 150 + 125 + 180);
  for (const t of ['Breakfast', 'Lunch', 'Dinner']) assert.ok(!g.isDone(s, byTitle(s, t)));
  const d = g.drinkSummary(s);
  assert.deepEqual([d.today, d.kcal, d.weekTotal, d.weekKcal, d.dryDays], [4, 605, 5, 755, 5]);
  assert.deepEqual(d.week.slice(-2), [1, 4]);
  assert.deepEqual(d.rows.map((r) => [r.name, r.n, r.kcal]), [['Beer', 2, 300], ['Wine', 1, 125], ['Old fashioned', 1, 180]]);
  assert.deepEqual(d.usual, { name: 'Beer', n: 3 });
  assert.deepEqual(d.yours, [{ name: 'Old fashioned', kcal: 180, carbs: 4 }]); // typed once, one tap next time
  assert.equal(g.addDrinks(s, [{ name: 'Espresso martini', kcal: 99999, count: 500 }]).food.length, s.food.length + 20); // AI output is clamped
  s = g.deleteFood(s, d.rows[0].lastId); // the minus button takes one beer off
  assert.deepEqual([g.drinkSummary(s).today, g.drinkSummary(s).rows[0].n], [3, 1]);
});

test('phone lock: the gate file lists only the apps that are free today, and opening a locked one is counted and fined', () => {
  let s = g.addPrivilege(g.addPrivilege(fresh(), 'Instagram'), 'Whats App');
  s = { ...s, privileges: [...s.privileges.slice(-2), ...s.privileges.slice(0, -2)] }; // Instagram is first to be locked
  assert.ok(g.gateFile(s).includes(`${D}:instagram\n`) && g.gateFile(s).includes(`${D}:whatsapp\n`));
  assert.equal(g.gateAttempt(s, 'instagram'), s); // not locked: nothing happens
  const day2 = g.addDays(D, 1);
  s = { ...g.rollover(s, day2), xp: 100 }; // a missed day locks the first privilege
  assert.ok(!g.gateFile(s).includes('instagram') && g.gateFile(s).includes(`${day2}:whatsapp\n`));
  assert.ok(!g.gateFile(s).includes(`${D}:`)); // yesterday's lines are gone, so a stale file opens nothing
  for (let i = 0; i < 7; i++) s = g.gateAttempt(s, 'Instagram');
  assert.deepEqual([s.attempts[g.gateTarget(s, 'INSTAGRAM')!.id], s.xp], [7, 50]); // 10 XP for each of the first 5 tries
  assert.equal(g.gateAttempt(s, 'tiktok'), s); // no such privilege
  assert.deepEqual(g.rollover(s, g.addDays(D, 2)).attempts, {});
});

test('tasks: due dates order the list, the quest names its tasks, a vague task splits into steps', () => {
  let s = fresh();
  s = g.addTodo(s, 'someday', 0);
  s = g.addTodo(s, 'next week', 1, g.addDays(D, 7));
  s = g.addTodo(s, 'late', 2, g.addDays(D, -2));
  s = g.addTodo(s, 'bad date', 0, 'tomorrow');
  assert.deepEqual(g.openTodos(s).map((t) => t.title), ['late', 'next week', 'someday', 'bad date']);
  assert.equal(s.todos.at(-1)!.due, undefined);
  assert.equal(g.dueLabel(s, g.openTodos(s)[0]), 'overdue 2 days');
  assert.deepEqual(g.todaysTodos(s).map((t) => t.title), ['late', 'next week']); // the quest asks for 2
  s = g.toggleTodo(s, s.todos[0].id); // any task counts, and one fewer is named
  assert.deepEqual(g.todaysTodos(s).map((t) => t.title), ['late']);
  const late = s.todos.find((t) => t.title === 'late')!;
  assert.equal(g.splitTodo(s, late.id, [{ title: 'only one' }]), s); // not a split
  s = g.splitTodo(s, late.id, [{ title: 'Find the form', difficulty: 0 }, { title: 'Fill it in', difficulty: 9 }, { title: ' ' }]);
  assert.ok(!s.todos.some((t) => t.title === 'late'));
  const steps = s.todos.filter((t) => t.due === late.due);
  assert.deepEqual(steps.map((t) => [t.title, t.difficulty]), [['Find the form', 0], ['Fill it in', 2]]);
  assert.deepEqual(g.runCommands(s, [{ op: 'task_add', title: 'Call bank', due: g.addDays(D, 1) }]).s.todos.at(-1)!.due, g.addDays(D, 1));
});

test('study plan: the quest shows the next session and only a finished quest moves it on', () => {
  let s = fresh();
  assert.equal(g.setStudy(s, 'Rust', []), s);
  s = g.setStudy(s, 'Rust', ['Install and run hello world', 'Ownership: 3 exercises', '']);
  const q = byTitle(s, 'Study or skill work');
  assert.equal(s.study!.sessions.length, 2);
  assert.equal(g.studyToday(s, q), 'Install and run hello world');
  assert.equal(g.studyToday(s, byTitle(s, 'Shower')), undefined);
  s = g.rollover(s, g.addDays(D, 1)); // not done: same session tomorrow
  assert.equal(g.studyToday(s, q), 'Install and run hello world');
  s = g.rollover(g.setProgress(s, q.id, byTitle(s, q.title).target), g.addDays(D, 2));
  assert.equal(g.studyToday(s, q), 'Ownership: 3 exercises');
  s = g.rollover(g.setProgress(s, q.id, byTitle(s, q.title).target), g.addDays(D, 3));
  assert.equal(g.studyToday(s, q), undefined); // plan has run out
  const gone = g.setStudy(g.deleteQuest(s, q.id), 'Go', ['Tour of Go, part 1']);
  assert.equal(byTitle(gone, 'Study or skill work').id, gone.study!.questId); // the quest is made again
});

test('money plan: budget is income minus bills and savings, limits flag a category, bills sort by due date', () => {
  let s = g.setBudget(fresh(), 500, '€');
  s = g.setMoneyPlan(s, { income: 0, save: 0, fixed: [], limits: {} });
  assert.equal(s.money.budget, 500); // no income: the typed budget stays
  s = g.setMoneyPlan(s, {
    income: 3000,
    save: 400,
    fixed: [{ name: 'Rent', amount: 1200, day: 31 }, { name: 'Phone', amount: 40, day: 3 }, { name: '', amount: 9, day: 1 }],
    limits: { 'Eating out': 100, Fun: 0, Nonsense: 5 },
  });
  assert.equal(s.money.budget, 1360);
  assert.equal(s.money.symbol, '€');
  assert.deepEqual(s.money.limits, { 'Eating out': 100 });
  assert.equal(g.spendable(1000, 900, [{ amount: 500 }]), 0); // never negative
  // D is 1 December: the phone bill is in 2 days, rent on the 31st
  assert.deepEqual(g.upcomingFixed(s).map((f) => [f.name, f.inDays]), [['Phone', 2], ['Rent', 30]]);
  const feb = g.upcomingFixed({ ...s, day: '2027-02-04' });
  assert.deepEqual(feb.map((f) => [f.name, f.inDays]), [['Rent', 24], ['Phone', 27]]); // the 31st falls on 28 February
  s = g.addExpense(s, 120, 'eating out', 'dinner');
  const row = g.spendSummary(s).byCategory[0];
  assert.deepEqual([row.category, row.amount, row.limit], ['Eating out', 120, 100]);
  s = g.setReview(s, ' Mostly dinners. ', ['Cook twice', '', 'a', 'b', 'c']);
  assert.deepEqual(s.money.review, { day: D, text: 'Mostly dinners.', cuts: ['Cook twice', 'a', 'b'] });
});

test('email: finds wait as proposals, taking one logs it on its date, each email is read once', () => {
  let s = fresh();
  s = g.setMail(
    s,
    ['m1', 'm2'],
    [{ total: 23.456, category: 'groceries', note: 'Corner market', day: g.addDays(D, -1) }, { total: 0, category: 'Fun', note: 'free' }],
    [{ title: 'Reply to landlord', difficulty: 7, due: g.addDays(D, 2) }, { title: '' }],
  );
  assert.deepEqual(s.mail.seen, ['m1', 'm2']);
  assert.equal(s.mail.bills.length, 1);
  assert.equal(s.mail.todos.length, 1);
  assert.equal(s.spend.length, 0); // nothing is logged yet
  assert.equal(s.todos.length, 0);
  s = g.takeMailBill(s, s.mail.bills[0].id);
  assert.deepEqual([s.spend[0].amount, s.spend[0].category, s.spend[0].day], [23.46, 'Groceries', g.addDays(D, -1)]);
  s = g.takeMailTodo(s, s.mail.todos[0].id);
  assert.deepEqual([s.todos[0].title, s.todos[0].difficulty, s.todos[0].due], ['Reply to landlord', 2, g.addDays(D, 2)]);
  assert.deepEqual([s.mail.bills, s.mail.todos], [[], []]);
  const old = JSON.parse(JSON.stringify(fresh()));
  delete old.mail;
  delete old.study;
  old.money = { budget: 900, symbol: '$' };
  const up = g.hydrate(old, D);
  assert.deepEqual(up.mail, { seen: [], bills: [], todos: [] }); // saves from before these features open cleanly
  assert.deepEqual([up.money.budget, up.money.fixed, up.money.limits, up.study], [900, [], {}, null]);
});
