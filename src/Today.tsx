import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  BREAK_XP,
  CLEAR_BONUS,
  EFFORT,
  HITS_TO_GROW,
  LOG_XP,
  Quest,
  State,
  TODO_XP,
  Todo,
  addDays,
  addTodo,
  adjustTarget,
  atStake,
  autoValue,
  breakLock,
  deleteTodo,
  dismissSuggestion,
  dueLabel,
  fmtTime,
  grade,
  growStep,
  isDone,
  isStepper,
  levelFor,
  lockedPrivileges,
  logActivity,
  logAmount,
  openTodos,
  parseDay,
  passMark,
  passed,
  questsFor,
  rankFor,
  saveQuest,
  setProgress,
  splitTodo,
  streakMult,
  studyToday,
  suggestion,
  tapQuest,
  todaysTodos,
  toggleTodo,
} from './game';
import { splitTask } from './ai';
import { MailBox } from './Mail';
import { askForReminders } from './notify';
import { getSecret } from './secrets';
import { Act } from './store';
import { Banner, Btn, C, Check, Chip, Dot, F, Field, Frame, GRADE_COLOR, Gauge, Group, Heading, Label, Pips, RankBadge, Sheet, buzz, st } from './ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Today({ s, act }: { s: State; act: Act }) {
  const [logOpen, setLogOpen] = useState(false);
  const [todo, setTodo] = useState('');
  const [diff, setDiff] = useState(0);
  const [due, setDue] = useState<number | null>(null); // days from today, null = no date
  const [splitting, setSplitting] = useState<string | null>(null);
  const [taskError, setTaskError] = useState('');
  const [adjust, setAdjust] = useState<string | null>(null);

  const d = parseDay(s.day);
  const lv = levelFor(s.xp);
  const rank = rankFor(lv.level);
  const quests = questsFor(s);
  const core = quests.filter((q) => !q.optional); // bonus quests do not count towards clearing the day
  const done = core.filter((q) => isDone(s, q)).length;
  const clear = core.length > 0 && done === core.length;
  const need = passMark(core.length); // enough to keep the streak; all of them pays the bonus on top
  const safe = passed(done, core.length);
  const mult = streakMult(s.streak);
  const dayGrade = grade(done, core.length); // live grade for today so far
  const yesterday = s.history.at(-1)?.day === addDays(s.day, -1) ? s.history.at(-1) : undefined;
  const hint = suggestion(s);
  const locked = lockedPrivileges(s);
  const stake = atStake(s);
  const colorOf = (q: Quest) => (q.penaltyDay ? C.danger : s.areas.find((a) => a.id === q.areaId)?.color ?? C.accent);
  // Pips follow the on-screen order: area by area.
  const ordered = s.areas.flatMap((a) => core.filter((q) => q.areaId === a.id));

  const submitTodo = () => {
    if (!todo.trim()) return;
    act((x) => addTodo(x, todo, diff, due === null ? undefined : addDays(x.day, due)));
    setTodo('');
    setDue(null);
  };

  // A vague task ("sort out taxes") is swapped for the steps Claude finds in it.
  const split = async (t: Todo) => {
    setTaskError('');
    setSplitting(t.id);
    try {
      const steps = await splitTask(t.title, await getSecret('claude_key'));
      buzz(true);
      act((x) => splitTodo(x, t.id, steps));
    } catch (e) {
      setTaskError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setSplitting(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 14, paddingBottom: 96 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {/* Player HUD */}
        <Frame color={rank.color} style={{ gap: 12 }}>
          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <Text style={st.dim}>
              {DAYS[d.getDay()]}, {MONTHS[d.getMonth()]} {d.getDate()}
            </Text>
            <View style={[st.row, { gap: 6 }]}>
              <Dot color={s.streak ? C.accent : C.line} />
              <Text style={[st.num, { color: s.streak ? C.accent : C.dim, fontSize: 13, fontWeight: '700' }]}>
                {s.streak}-day streak{mult > 1 ? `  ·  XP x${mult.toFixed(2)}` : ''}
              </Text>
            </View>
          </View>

          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              <Text style={[st.num, { fontFamily: F.black, color: C.text, fontSize: 62, lineHeight: 68 }]}>{lv.level}</Text>
              <View style={{ paddingBottom: 10 }}>
                <Label>Level</Label>
                <Text style={{ fontFamily: F.display, color: rank.color, fontSize: 15, letterSpacing: 1.8, textTransform: 'uppercase' }}>{rank.title}</Text>
              </View>
            </View>
            <RankBadge rank={rank.rank} color={rank.color} size={60} />
          </View>

          <View style={{ gap: 6 }}>
            <Gauge value={lv.into / lv.need} segments={24} />
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Text style={[st.dim, st.num]}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{lv.into}</Text> / {lv.need} XP
              </Text>
              <Text style={[st.dim, st.num]}>
                {lv.need - lv.into} to level {lv.level + 1}
              </Text>
            </View>
          </View>
        </Frame>

        {/* Today's run */}
        <View style={[st.card, { gap: 12 }, clear && { backgroundColor: C.accentSoft, borderColor: C.rule }]}>
          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <Text style={[st.num, { fontFamily: F.display, color: clear ? C.accent : C.text, fontSize: 17, letterSpacing: 1.5, textTransform: 'uppercase', flexShrink: 1 }]}>
              {clear ? 'All clear' : `${done} of ${core.length} quests`}
            </Text>
            <View style={[st.row, { gap: 10 }]}>
              <Text style={[st.num, { color: C.accent, fontSize: 14, fontWeight: '800' }]}>+{s.dayXp} XP</Text>
              <RankBadge rank={dayGrade} color={GRADE_COLOR[dayGrade]} size={44} />
            </View>
          </View>
          <Pips items={ordered.map((q) => ({ color: colorOf(q), done: isDone(s, q) }))} />
          <Text style={st.dim}>
            {clear
              ? `Bonus +${s.bonus} XP paid. Your streak grows at midnight.`
              : safe
                ? `Streak is safe: ${need} of ${core.length} is enough. Clear all ${core.length} for +${Math.round(CLEAR_BONUS * mult)} XP.`
                : core.length
                  ? `${need - done} more to keep your streak (${need} of ${core.length} is enough). Clear all for +${Math.round(CLEAR_BONUS * mult)} XP.${
                      stake.length ? ` Fall short and you lose: ${stake.map((p) => p.title).join(', ')}.` : ''
                    }`
                  : 'No quests scheduled today. Add some in the Quests tab.'}
          </Text>
        </View>

        {locked.length > 0 && (
          <Frame color={C.danger} style={{ backgroundColor: C.dangerSoft, gap: 4 }}>
            <Text style={{ fontFamily: F.display, color: C.danger, fontSize: 17, letterSpacing: 1.5, textTransform: 'uppercase' }}>Locked today</Text>
            <Text style={[st.dim, { color: '#E5B7B2', marginBottom: 8 }]}>
              You missed {s.missRun === 1 ? 'yesterday' : `${s.missRun} days in a row`}. Do {need} of {core.length} quests today to unlock everything tomorrow.
            </Text>
            {locked.map((p) => {
              const broke = s.broken.includes(p.id);
              return (
                <View key={p.id} style={[st.row, { minHeight: 48, borderTopWidth: 1, borderTopColor: 'rgba(255,107,94,0.25)' }]}>
                  <Text style={[st.body, { flex: 1, fontWeight: '700' }, broke && { color: C.dim, textDecorationLine: 'line-through' }]}>{p.title}</Text>
                  {broke ? (
                    <Text style={[st.num, { color: C.danger, fontWeight: '700' }]}>Fined</Text>
                  ) : (
                    <Pressable
                      onPress={() => (buzz(true), act((x) => breakLock(x, p.id)))}
                      accessibilityRole="button"
                      accessibilityLabel={`I used ${p.title}, take ${BREAK_XP} XP`}
                      hitSlop={8}
                      style={({ pressed }) => [
                        { borderWidth: 1, borderColor: C.danger, borderRadius: 2, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
                        pressed && { opacity: 0.5 },
                      ]}
                    >
                      <Text style={[st.num, { color: C.danger, fontWeight: '700', fontSize: 14 }]}>I used it  −{Math.min(BREAK_XP, s.xp)} XP</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </Frame>
        )}

        {yesterday && yesterday.total > 0 && (
          <View style={[st.row, { gap: 10, paddingHorizontal: 4 }]}>
            <Dot color={passed(yesterday.done, yesterday.total) ? C.accent : C.danger} />
            <Text style={[st.dim, { flex: 1 }]}>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                Yesterday {yesterday.done}/{yesterday.total}, grade {grade(yesterday.done, yesterday.total)}.
              </Text>{' '}
              {yesterday.done === yesterday.total ? 'Day cleared.' : passed(yesterday.done, yesterday.total) ? 'Streak kept.' : 'Streak reset. A penalty quest was added.'}
            </Text>
          </View>
        )}

        {hint && (
          <Banner
            actions={[
              { label: 'Add quest', primary: true, onPress: () => act((x) => saveQuest(x, { title: hint.title, areaId: hint.areaId })) },
              { label: 'No', onPress: () => act((x) => dismissSuggestion(x, hint.title)) },
            ]}
          >
            You logged “{hint.title}” on 3 different days. Make it a daily quest?
          </Banner>
        )}

        {!s.settings.askedReminders && (
          <Banner
            actions={[
              {
                label: 'Turn on',
                primary: true,
                onPress: async () => {
                  const ok = await askForReminders();
                  act((x) => ({ ...x, settings: { ...x.settings, askedReminders: true, reminders: ok } }));
                },
              },
              { label: 'Not now', onPress: () => act((x) => ({ ...x, settings: { ...x.settings, askedReminders: true } })) },
            ]}
          >
            Turn on reminders? A morning start, and an evening warning if quests are left.
          </Banner>
        )}

        {s.areas.map((a) => {
          const qs = quests.filter((q) => q.areaId === a.id);
          const isTasks = a.id === 'tasks';
          if (!qs.length && !isTasks) return null;
          const areaDone = qs.filter((q) => isDone(s, q)).length;
          return (
            <View key={a.id} style={{ gap: 8, marginTop: 8 }}>
              <Heading
                color={a.color}
                right={
                  <Text style={[st.num, { color: qs.length && areaDone === qs.length ? a.color : C.dim, fontSize: 13, fontWeight: '700' }]}>
                    {areaDone}/{qs.length}
                  </Text>
                }
              >
                {a.name}
              </Heading>

              <Group>
                {qs.map((q) => (
                  <QuestRow key={q.id} s={s} q={q} color={colorOf(q)} onPress={() => (buzz(), act((x) => tapQuest(x, q.id)))} onMore={() => setAdjust(q.id)} />
                ))}

                {isTasks &&
                  [...openTodos(s), ...s.todos.filter((t) => t.doneOn)].map((t) => (
                    <Pressable
                      key={t.id}
                      onPress={() => (buzz(), act((x) => toggleTodo(x, t.id)))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: !!t.doneOn }}
                      accessibilityLabel={t.title}
                      style={({ pressed }) => [st.questRow, pressed && { backgroundColor: C.raised }]}
                    >
                      <Check done={!!t.doneOn} color={a.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={[st.body, !!t.doneOn && doneText]}>{t.title}</Text>
                        <Text style={st.dim}>
                          {EFFORT[t.difficulty]} task
                          {!!t.due && !t.doneOn && <Text style={t.due < s.day ? { color: C.danger, fontWeight: '700' } : undefined}>{`  ·  ${dueLabel(s, t)}`}</Text>}
                        </Text>
                      </View>
                      <Text style={[xpText, st.num, !!t.doneOn && { color: C.dim }]}>+{t.xp ?? Math.round(TODO_XP[t.difficulty] * mult)}</Text>
                      {!t.doneOn && (
                        <Pressable onPress={() => split(t)} disabled={!!splitting} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Break ${t.title} into steps`}>
                          <Text style={{ color: C.accent, fontSize: 13, fontWeight: '700', paddingLeft: 6 }}>{splitting === t.id ? '…' : 'Steps'}</Text>
                        </Pressable>
                      )}
                      {!t.doneOn && (
                        <Pressable onPress={() => act((x) => deleteTodo(x, t.id))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${t.title}`}>
                          <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
                        </Pressable>
                      )}
                    </Pressable>
                  ))}

                {isTasks && (
                  <View style={{ padding: 12, gap: 10 }}>
                    <View style={[st.row, { gap: 8 }]}>
                      <TextInput
                        value={todo}
                        onChangeText={setTodo}
                        placeholder="Add a task for today"
                        placeholderTextColor={C.dim}
                        selectionColor={C.accent}
                        returnKeyType="done"
                        onSubmitEditing={submitTodo}
                        accessibilityLabel="New task"
                        style={[st.field, { flex: 1, borderWidth: 0, backgroundColor: C.raised }]}
                      />
                      <Btn label="Add" onPress={submitTodo} disabled={!todo.trim()} style={{ minHeight: 46, paddingHorizontal: 16 }} />
                    </View>
                    <View style={st.wrap}>
                      {EFFORT.map((e, i) => (
                        <Chip key={e} label={`${e} +${TODO_XP[i]}`} on={diff === i} color={a.color} onPress={() => setDiff(i)} />
                      ))}
                    </View>
                    <View style={st.wrap}>
                      {DUE.map(([label, n]) => (
                        <Chip key={label} label={label} on={due === n} color={a.color} onPress={() => setDue(n)} />
                      ))}
                    </View>
                    <Text style={st.dim}>“Steps” on a task has Claude break it into small ones. Dated tasks go to the top when they come due.</Text>
                    {!!taskError && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{taskError}</Text>}
                  </View>
                )}
                {isTasks && <MailBox s={s} act={act} kind="todos" />}
              </Group>
            </View>
          );
        })}
      </ScrollView>

      <Pressable
        onPress={() => setLogOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Log an activity"
        style={({ pressed }) => [fab, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Text style={{ color: C.bg, fontWeight: '900', fontSize: 20, marginTop: -2 }}>+</Text>
        <Text style={{ fontFamily: F.display, color: C.bg, fontSize: 13, letterSpacing: 2 }}>LOG</Text>
      </Pressable>

      <LogSheet s={s} act={act} visible={logOpen} onClose={() => setLogOpen(false)} />
      {adjust && <AdjustSheet s={s} act={act} questId={adjust} onClose={() => setAdjust(null)} />}
    </View>
  );
}

const DUE: [string, number | null][] = [
  ['No date', null],
  ['Today', 0],
  ['Tomorrow', 1],
  ['In a week', 7],
];

function QuestRow({ s, q, color, onPress, onMore }: { s: State; q: Quest; color: string; onPress: () => void; onMore: () => void }) {
  const done = isDone(s, q);
  const cur = s.progress[q.id] ?? 0;
  const fromData = !!q.auto && autoValue(s, q) !== undefined; // filled in from tasks, the food log or sleep data
  const quantity = q.target > 1 && !q.auto && !q.penaltyDay; // push-ups, minutes, pages: can log sets and nudge the target
  const showCount = q.target > 1 && (isStepper(q) || fromData || cur > 0);
  const hint = (() => {
    const sleep = s.sleep[s.day];
    if (q.auto === 'todos') {
      const next = todaysTodos(s).map((t) => t.title); // the quest names its tasks instead of saying "2 tasks"
      return next.length ? `next: ${next.join(' · ')}` : done ? '' : 'add tasks below';
    }
    const session = studyToday(s, q);
    if (session) return session;
    if (s.study?.questId === q.id) return 'plan finished: make the next one on the Quests tab';
    if (q.auto === 'sleep') return !fromData ? 'tap if you slept enough' : sleep?.source === 'whoop' ? 'from WHOOP' : 'from your entry';
    if (q.auto === 'bed') return fromData ? `in bed ${fmtTime(sleep!.bed!)} last night, target ${fmtTime(s.settings.bedBy)}` : 'last night, tap if you were';
    if (q.auto === 'wake') return fromData ? `up ${fmtTime(sleep!.wake!)}, target ${fmtTime(s.settings.wakeBy)}` : `by ${fmtTime(s.settings.wakeBy)}`;
    if (q.auto === 'spend') return fromData ? 'from your spending log' : 'log it on the Money tab';
    if (fromData) return 'from your food log';
    if (isStepper(q) && !done) return 'tap to add 1';
    if (!q.adaptive) return '';
    const left = HITS_TO_GROW - q.hitRun; // so the next step up is something to aim at, not a surprise
    return `${left} more ${left === 1 ? 'hit' : 'hits'} to +${growStep(q.target)}`;
  })();
  const amount = q.target > 1 ? `${showCount ? `${cur}/` : ''}${q.target} ${q.unit}` : '';
  const sub = [amount, hint, q.optional ? 'bonus' : ''].filter(Boolean).join('  ·  ');
  return (
    <Pressable
      onPress={onPress}
      disabled={fromData}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`${q.title}${sub ? `, ${sub}` : ''}`}
      style={({ pressed }) => [st.questRow, !!q.penaltyDay && { backgroundColor: C.dangerSoft }, pressed && { backgroundColor: C.raised }]}
    >
      <Check done={done} color={color} partial={showCount && cur > 0 && cur < 100 ? Math.floor(cur) : undefined} />
      <View style={{ flex: 1 }}>
        <Text style={[st.body, done && doneText]}>{q.title}</Text>
        {!!sub && <Text style={[st.dim, st.num]}>{sub}</Text>}
      </View>
      <Text style={[xpText, st.num, done && { color: C.dim }]}>+{s.awarded[q.id] ?? Math.round(q.xp * streakMult(s.streak))}</Text>
      {quantity && (
        <Pressable onPress={onMore} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Log sets or change the target for ${q.title}`}>
          <Text style={{ color: C.text, fontSize: 20, fontWeight: '900', paddingLeft: 6, letterSpacing: 1 }}>···</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

/** Quick edits without leaving Today: log a set, or nudge the daily target up or down. */
function AdjustSheet({ s, act, questId, onClose }: { s: State; act: Act; questId: string; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const q = s.quests.find((x) => x.id === questId);
  if (!q) return null;
  const cur = s.progress[q.id] ?? 0;
  const best = Math.max(cur, ...s.records.filter((r) => r.questId === q.id).map((r) => r.amount));
  const add = (n: number) => {
    if (!(n > 0)) return;
    buzz();
    act((x) => logAmount(x, q.id, n));
    setAmount('');
  };
  return (
    <Sheet visible onClose={onClose} title={q.title}>
      <Text style={[st.display, st.num, { fontSize: 34 }]}>
        {cur}
        <Text style={{ fontFamily: 'System', color: C.dim, fontSize: 16, fontWeight: '600' }}>
          {' '}/ {q.target} {q.unit} today
        </Text>
      </Text>
      <Text style={[st.dim, st.num]}>
        Best day: {best} {q.unit}
      </Text>

      <Label>Log what you just did</Label>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={amount} onChangeText={setAmount} placeholder={q.unit || 'amount'} keyboardType="number-pad" accessibilityLabel="Amount done" style={{ flex: 1 }} />
        <Btn label="Add" onPress={() => add(Math.round(Number(amount) || 0))} disabled={!(Number(amount) > 0)} />
      </View>
      <View style={st.wrap}>
        {[1, 5, 10, 20].map((n) => (
          <Chip key={n} label={`+${n}`} on={false} onPress={() => add(n)} />
        ))}
        <Chip label="Reset today" on={false} onPress={() => act((x) => setProgress(x, q.id, 0))} />
      </View>

      <Label>Daily target</Label>
      <View style={[st.row, { gap: 8, justifyContent: 'space-between' }]}>
        {[-5, -1].map((n) => (
          <Chip key={n} label={`−${-n}`} on={false} onPress={() => act((x) => adjustTarget(x, q.id, n))} />
        ))}
        <Text style={[st.display, st.num, { fontSize: 20, flex: 1, textAlign: 'center' }]}>
          {q.target} {q.unit}
        </Text>
        {[1, 5].map((n) => (
          <Chip key={n} label={`+${n}`} on={false} onPress={() => act((x) => adjustTarget(x, q.id, n))} />
        ))}
      </View>
      <Btn label="Done" onPress={onClose} />
    </Sheet>
  );
}

function LogSheet({ s, act, visible, onClose }: { s: State; act: Act; visible: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [areaId, setAreaId] = useState(s.areas[0]?.id ?? '');
  const [effort, setEffort] = useState(1);
  const area = s.areas.find((a) => a.id === areaId) ?? s.areas[0];
  const recent = [...new Map(s.logs.filter((l) => l.xp >= 0).map((l) => [l.title.toLowerCase(), l])).values()].slice(0, 6);
  const xp = Math.round(LOG_XP[effort] * streakMult(s.streak));

  return (
    <Sheet visible={visible} onClose={onClose} title="Log anything">
      <Text style={st.dim}>Did something that is not on the list? It still counts.</Text>
      <Field value={title} onChangeText={setTitle} placeholder="What did you do?" accessibilityLabel="Activity" />
      {recent.length > 0 && (
        <View style={st.wrap}>
          {recent.map((l) => (
            <Chip
              key={l.id}
              label={l.title}
              on={title.toLowerCase() === l.title.toLowerCase()}
              onPress={() => {
                setTitle(l.title);
                setAreaId(l.areaId);
              }}
            />
          ))}
        </View>
      )}
      <Label>Area</Label>
      <View style={st.wrap}>
        {s.areas.map((a) => (
          <Chip key={a.id} label={a.name} on={a.id === area?.id} color={a.color} onPress={() => setAreaId(a.id)} />
        ))}
      </View>
      <Label>Effort</Label>
      <View style={st.wrap}>
        {EFFORT.map((e, i) => (
          <Chip key={e} label={e} on={effort === i} onPress={() => setEffort(i)} />
        ))}
      </View>
      <Btn
        label={`Log it  +${xp} XP`}
        disabled={!title.trim() || !area}
        onPress={() => {
          buzz(true);
          act((x) => logActivity(x, title, area!.id, effort));
          setTitle('');
          onClose();
        }}
      />
    </Sheet>
  );
}

const doneText = { color: C.dim, textDecorationLine: 'line-through' } as const;
const xpText = { color: C.accent, fontWeight: '700', fontSize: 14 } as const;
const fab = {
  position: 'absolute',
  right: 16,
  bottom: 16,
  flexDirection: 'row',
  gap: 6,
  backgroundColor: C.accent,
  borderRadius: 2,
  minHeight: 50,
  paddingHorizontal: 20,
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: '#000',
  shadowOpacity: 0.45,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
} as const;
