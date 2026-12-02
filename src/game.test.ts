import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from './game.ts';

const D = '2026-12-01'; // a Tuesday
const fresh = () => g.initial(D);
const byTitle = (s: g.State, t: string) => s.quests.find((q) => q.title === t)!;
const clearAll = (s: g.State) => {
  const need = Math.max(0, ...g.questsFor(s).filter((q) => q.auto).map((q) => q.target));
  for (let i = 0; i < need; i++) {
    s = g.addTodo(s, `task ${i}`, 0);
    s = g.toggleTodo(s, s.todos.at(-1)!.id);
  }
  for (const q of g.questsFor(s)) if (!q.auto) s = g.setProgress(s, q.id, q.target);
  return s;
};

test('levels: thresholds and ranks', () => {
  assert.deepEqual(g.levelFor(0), { level: 1, into: 0, need: 100 });
  assert.equal(g.levelFor(99).level, 1);
  assert.equal(g.levelFor(100).level, 2);
  assert.deepEqual(g.levelFor(100 + 140 + 5), { level: 3, into: 5, need: 180 });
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

test('adaptive targets rise after a week of hits, fall after 2 misses, stay between half and 3x', () => {
  let s = fresh();
  const id = byTitle(s, 'Push-ups').id;
  const target = () => s.quests.find((q) => q.id === id)!.target;
  let day = D;
  const hitDays = (n: number) => {
    for (let i = 0; i < n; i++) {
      s = g.setProgress(s, id, target());
      s = g.rollover(s, (day = g.addDays(day, 1)));
    }
  };
  hitDays(6);
  assert.equal(target(), 10);
  hitDays(1);
  assert.equal(target(), 11);
  s = g.rollover(s, (day = g.addDays(day, 1)));
  assert.equal(target(), 11); // one miss changes nothing
  s = g.rollover(s, (day = g.addDays(day, 1)));
  assert.equal(target(), 10);
  hitDays(7 * 40);
  assert.equal(target(), 30); // capped at 3x
  for (let i = 0; i < 3; i++) s = g.rollover(s, (day = g.addDays(day, 25)));
  assert.equal(target(), 5); // floored at half
  assert.equal(byTitle(s, 'Breakfast').target, 1); // check-offs never change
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
  assert.equal(s.areas.length, 6);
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
  assert.equal(g.hydrate({ junk: true }, D).quests.length, 13);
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
  assert.equal(g.grade(13, 13), 'S');
  assert.equal(g.grade(0, 13), 'E');
});
