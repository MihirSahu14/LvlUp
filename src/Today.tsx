import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  CLEAR_BONUS,
  EFFORT,
  LOG_XP,
  Quest,
  State,
  TODO_XP,
  addDays,
  addTodo,
  deleteTodo,
  dismissSuggestion,
  grade,
  isDone,
  isStepper,
  levelFor,
  logActivity,
  parseDay,
  questsFor,
  rankFor,
  saveQuest,
  streakMult,
  suggestion,
  tapQuest,
  toggleTodo,
} from './game';
import { askForReminders } from './notify';
import { Act } from './store';
import { Bar, Btn, C, Card, Check, Chip, Field, Label, Sheet, buzz, st } from './ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Today({ s, act }: { s: State; act: Act }) {
  const [logOpen, setLogOpen] = useState(false);
  const [todo, setTodo] = useState('');
  const [diff, setDiff] = useState(0);

  const d = parseDay(s.day);
  const lv = levelFor(s.xp);
  const rank = rankFor(lv.level);
  const quests = questsFor(s);
  const done = quests.filter((q) => isDone(s, q)).length;
  const clear = quests.length > 0 && done === quests.length;
  const mult = streakMult(s.streak);
  const yesterday = s.history.at(-1)?.day === addDays(s.day, -1) ? s.history.at(-1) : undefined;
  const hint = suggestion(s);

  const submitTodo = () => {
    if (!todo.trim()) return;
    act((x) => addTodo(x, todo, diff));
    setTodo('');
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 96 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View>
          <Label>
            {DAYS[d.getDay()]}, {MONTHS[d.getMonth()]} {d.getDate()}
          </Label>
          <View style={[st.row, { justifyContent: 'space-between', marginTop: 6 }]}>
            <Text style={st.h1}>
              Level <Text style={st.num}>{lv.level}</Text>
            </Text>
            <View style={[st.row, { gap: 8 }]}>
              <View style={{ borderColor: rank.color, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ color: rank.color, fontWeight: '900', fontSize: 15 }}>{rank.rank}</Text>
              </View>
              <Text style={{ color: C.dim, fontSize: 15, fontWeight: '600' }}>{rank.title}</Text>
            </View>
          </View>
          <View style={{ marginTop: 10, gap: 6 }}>
            <Bar value={lv.into / lv.need} />
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Text style={[st.dim, st.num]}>
                {lv.into} / {lv.need} XP
              </Text>
              <Text style={[st.dim, st.num]}>
                Streak {s.streak} {s.streak === 1 ? 'day' : 'days'}
                {mult > 1 ? `  ·  XP x${mult.toFixed(2)}` : ''}
              </Text>
            </View>
          </View>
        </View>

        <Card style={clear ? { borderColor: C.accent } : undefined}>
          <View style={[st.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
            <Label color={clear ? C.accent : C.dim}>{clear ? 'All clear' : "Today's quests"}</Label>
            <Text style={[st.dim, st.num]}>+{s.dayXp} XP today</Text>
          </View>
          <Text style={[st.h1, st.num, { marginBottom: 10 }]}>
            {done}
            <Text style={{ color: C.dim, fontSize: 20 }}> / {quests.length}</Text>
          </Text>
          <Bar value={quests.length ? done / quests.length : 0} height={8} />
          <Text style={[st.dim, { marginTop: 10 }]}>
            {clear
              ? `Bonus +${s.bonus} XP paid. Streak grows at midnight.`
              : `Clear all ${quests.length} for +${Math.round(CLEAR_BONUS * mult)} XP and to keep your streak.`}
          </Text>
        </Card>

        {yesterday && yesterday.total > 0 && (
          <Card style={{ paddingVertical: 12 }}>
            <Text style={st.dim}>
              <Text style={{ color: C.text, fontWeight: '700' }}>
                Yesterday: {yesterday.done}/{yesterday.total}, grade {grade(yesterday.done, yesterday.total)}.
              </Text>{' '}
              {yesterday.done === yesterday.total ? 'Day cleared.' : 'Streak reset. A penalty quest is on today’s list.'}
            </Text>
          </Card>
        )}

        {!s.settings.askedReminders && (
          <Card style={{ gap: 12 }}>
            <Text style={st.body}>Turn on reminders? A morning start and an evening warning if quests are left.</Text>
            <View style={[st.row, { gap: 8 }]}>
              <Btn
                label="Turn on"
                style={{ flex: 1 }}
                onPress={async () => {
                  const ok = await askForReminders();
                  act((x) => ({ ...x, settings: { ...x.settings, askedReminders: true, reminders: ok } }));
                }}
              />
              <Btn
                label="Not now"
                kind="ghost"
                style={{ flex: 1 }}
                onPress={() => act((x) => ({ ...x, settings: { ...x.settings, askedReminders: true } }))}
              />
            </View>
          </Card>
        )}

        {hint && (
          <Card style={{ gap: 12 }}>
            <Text style={st.body}>
              You logged “{hint.title}” on 3 different days. Make it a daily quest?
            </Text>
            <View style={[st.row, { gap: 8 }]}>
              <Btn label="Add quest" style={{ flex: 1 }} onPress={() => act((x) => saveQuest(x, { title: hint.title, areaId: hint.areaId }))} />
              <Btn label="No" kind="ghost" style={{ flex: 1 }} onPress={() => act((x) => dismissSuggestion(x, hint.title))} />
            </View>
          </Card>
        )}

        {s.areas.map((a) => {
          const qs = quests.filter((q) => q.areaId === a.id);
          const isTasks = a.id === 'tasks';
          if (!qs.length && !isTasks) return null;
          return (
            <View key={a.id} style={{ gap: 8 }}>
              <View style={[st.row, { justifyContent: 'space-between', marginTop: 6 }]}>
                <View style={[st.row, { gap: 8 }]}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: a.color }} />
                  <Label color={C.text}>{a.name}</Label>
                </View>
                <Text style={[st.dim, st.num]}>
                  {qs.filter((q) => isDone(s, q)).length}/{qs.length}
                </Text>
              </View>

              {qs.map((q) => (
                <QuestRow key={q.id} s={s} q={q} color={a.color} onPress={() => (buzz(), act((x) => tapQuest(x, q.id)))} />
              ))}

              {isTasks && (
                <>
                  {s.todos.map((t) => (
                    <Pressable
                      key={t.id}
                      onPress={() => (buzz(), act((x) => toggleTodo(x, t.id)))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: !!t.doneOn }}
                      accessibilityLabel={t.title}
                      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.6 }]}
                    >
                      <Check done={!!t.doneOn} color={a.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={[st.body, !!t.doneOn && doneText]}>{t.title}</Text>
                        <Text style={st.dim}>{EFFORT[t.difficulty]} task</Text>
                      </View>
                      <Text style={[xpText, st.num]}>+{t.xp ?? Math.round(TODO_XP[t.difficulty] * mult)}</Text>
                      {!t.doneOn && (
                        <Pressable onPress={() => act((x) => deleteTodo(x, t.id))} hitSlop={10} accessibilityLabel={`Delete ${t.title}`}>
                          <Text style={{ color: C.dim, fontSize: 20, paddingLeft: 4 }}>×</Text>
                        </Pressable>
                      )}
                    </Pressable>
                  ))}
                  <Card style={{ gap: 10, padding: 12 }}>
                    <View style={[st.row, { gap: 8 }]}>
                      <Field
                        value={todo}
                        onChangeText={setTodo}
                        placeholder="Add a task for today"
                        returnKeyType="done"
                        onSubmitEditing={submitTodo}
                        accessibilityLabel="New task"
                        style={{ flex: 1 }}
                      />
                      <Btn label="Add" onPress={submitTodo} disabled={!todo.trim()} style={{ minHeight: 46, paddingHorizontal: 16 }} />
                    </View>
                    <View style={st.wrap}>
                      {EFFORT.map((e, i) => (
                        <Chip key={e} label={`${e} +${TODO_XP[i]}`} on={diff === i} color={a.color} onPress={() => setDiff(i)} />
                      ))}
                    </View>
                  </Card>
                </>
              )}
            </View>
          );
        })}
      </ScrollView>

      <Pressable
        onPress={() => setLogOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Log an activity"
        style={({ pressed }) => [fab, pressed && { opacity: 0.7 }]}
      >
        <Text style={{ color: C.bg, fontWeight: '800', fontSize: 16 }}>+ Log</Text>
      </Pressable>

      <LogSheet s={s} act={act} visible={logOpen} onClose={() => setLogOpen(false)} />
    </View>
  );
}

function QuestRow({ s, q, color, onPress }: { s: State; q: Quest; color: string; onPress: () => void }) {
  const done = isDone(s, q);
  const cur = s.progress[q.id] ?? 0;
  const counts = isStepper(q) || !!q.auto;
  const penalty = !!q.penaltyDay;
  const sub = q.auto
    ? `${cur}/${q.target} done. Fills as you finish tasks below.`
    : q.target > 1
      ? `${counts ? `${cur}/` : ''}${q.target} ${q.unit}${isStepper(q) && !done ? '  ·  tap to add 1' : ''}`
      : '';
  return (
    <Pressable
      onPress={onPress}
      disabled={!!q.auto}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`${q.title}${sub ? `, ${sub}` : ''}`}
      style={({ pressed }) => [rowStyle, penalty && { borderColor: C.danger }, pressed && { opacity: 0.6 }]}
    >
      <Check done={done} color={penalty ? C.danger : color} partial={counts && cur > 0 ? cur : undefined} />
      <View style={{ flex: 1 }}>
        <Text style={[st.body, done && doneText]}>{q.title}</Text>
        {!!sub && <Text style={[st.dim, st.num]}>{sub}</Text>}
        {q.adaptive && !q.auto && <Text style={st.dim}>Adapts to you</Text>}
      </View>
      <Text style={[xpText, st.num, done && { color: C.dim }]}>+{s.awarded[q.id] ?? Math.round(q.xp * streakMult(s.streak))}</Text>
    </Pressable>
  );
}

function LogSheet({ s, act, visible, onClose }: { s: State; act: Act; visible: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [areaId, setAreaId] = useState(s.areas[0]?.id ?? '');
  const [effort, setEffort] = useState(1);
  const area = s.areas.find((a) => a.id === areaId) ?? s.areas[0];
  const recent = [...new Map(s.logs.map((l) => [l.title.toLowerCase(), l])).values()].slice(0, 6);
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

const rowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
  backgroundColor: C.card,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: C.line,
  paddingHorizontal: 14,
  paddingVertical: 12,
  minHeight: 56,
} as const;
const doneText = { color: C.dim, textDecorationLine: 'line-through' } as const;
const xpText = { color: C.accent, fontWeight: '700', fontSize: 14 } as const;
const fab = {
  position: 'absolute',
  right: 16,
  bottom: 16,
  backgroundColor: C.accent,
  borderRadius: 26,
  minHeight: 48,
  paddingHorizontal: 18,
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: '#000',
  shadowOpacity: 0.4,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
} as const;
