import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { ALL_DAYS, Area, Quest, State, deleteArea, deleteQuest, initial, saveArea, saveQuest } from './game';
import { askForReminders } from './notify';
import { Act } from './store';
import { AREA_COLORS, Btn, C, Card, Chip, Field, Label, Sheet, st } from './ui';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
const daysLabel = (days: number[]) =>
  days.length === 7 ? 'Every day' : [...days].sort().map((d) => DAY_NAMES[d].slice(0, 3)).join(' ');

type QuestDraft = Partial<Quest> & { areaId: string };

export function Manage({ s, act }: { s: State; act: Act }) {
  const [quest, setQuest] = useState<QuestDraft | null>(null);
  const [area, setArea] = useState<Partial<Area> | null>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  const setSetting = (patch: Partial<State['settings']>) => act((x) => ({ ...x, settings: { ...x.settings, ...patch } }));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}>
      <Text style={st.h1}>Quests</Text>
      <Text style={st.dim}>Tap a quest to change it. Everything here shapes your daily list.</Text>

      {s.areas.map((a) => (
        <Card key={a.id} style={{ gap: 4 }}>
          <Pressable onPress={() => setArea(a)} accessibilityRole="button" accessibilityLabel={`Edit area ${a.name}`} style={[st.row, { minHeight: 40 }]}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: a.color }} />
            <Text style={[st.body, { fontWeight: '800', flex: 1 }]}>
              {a.name} <Text style={[st.dim, { fontWeight: '400' }]}>· {a.stat}</Text>
            </Text>
            <Text style={st.dim}>Edit</Text>
          </Pressable>
          {s.quests
            .filter((q) => q.areaId === a.id && !q.penaltyDay)
            .map((q) => (
              <Pressable
                key={q.id}
                onPress={() => setQuest(q)}
                accessibilityRole="button"
                accessibilityLabel={`Edit quest ${q.title}`}
                style={({ pressed }) => [st.row, { minHeight: 48, borderTopWidth: 1, borderTopColor: C.line }, pressed && { opacity: 0.6 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={st.body}>{q.title}</Text>
                  <Text style={st.dim}>
                    {q.target > 1 ? `${q.target} ${q.unit} · ` : ''}
                    {daysLabel(q.days)}
                    {q.adaptive ? ' · adapts' : ''}
                  </Text>
                </View>
                <Text style={{ color: C.accent, fontWeight: '700' }}>+{q.xp}</Text>
              </Pressable>
            ))}
          <Btn label="+ Add quest" kind="ghost" onPress={() => setQuest({ areaId: a.id })} style={{ marginTop: 8, minHeight: 44 }} />
        </Card>
      ))}
      <Btn label="+ New area" kind="ghost" onPress={() => setArea({ color: AREA_COLORS[s.areas.length % AREA_COLORS.length] })} />

      <Text style={[st.h1, { marginTop: 12 }]}>Reminders</Text>
      <Card style={{ gap: 14 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Text style={st.body}>Keep me on track</Text>
          <Switch
            value={s.settings.reminders}
            accessibilityLabel="Reminders"
            trackColor={{ true: C.accent, false: C.line }}
            onValueChange={async (on) => setSetting({ askedReminders: true, reminders: on ? await askForReminders() : false })}
          />
        </View>
        {!s.settings.reminders && s.settings.askedReminders && (
          <Text style={st.dim}>If the switch will not stay on, allow notifications for LevelUp in the iPhone Settings app.</Text>
        )}
        <Stepper label="Morning start" value={s.settings.morningHour} min={4} max={12} onChange={(morningHour) => setSetting({ morningHour })} />
        <Stepper label="Evening warning" value={s.settings.eveningHour} min={13} max={23} onChange={(eveningHour) => setSetting({ eveningHour })} />
      </Card>

      <Text style={[st.h1, { marginTop: 12 }]}>Danger zone</Text>
      <Btn
        label={armed ? 'Tap again to erase everything' : 'Reset all progress'}
        kind="danger"
        onPress={() => (armed ? (act((x) => initial(x.day)), setArmed(false)) : setArmed(true))}
      />

      {quest && <QuestSheet s={s} act={act} draft={quest} onClose={() => setQuest(null)} />}
      {area && <AreaSheet s={s} act={act} draft={area} onClose={() => setArea(null)} />}
    </ScrollView>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const step = (d: number) => onChange(Math.max(min, Math.min(max, value + d)));
  return (
    <View style={[st.row, { justifyContent: 'space-between' }]}>
      <Text style={st.body}>{label}</Text>
      <View style={[st.row, { gap: 8 }]}>
        <Chip label="−" on={false} onPress={() => step(-1)} />
        <Text style={[st.body, st.num, { width: 84, textAlign: 'center', fontWeight: '700' }]}>{hourLabel(value)}</Text>
        <Chip label="+" on={false} onPress={() => step(1)} />
      </View>
    </View>
  );
}

function QuestSheet({ s, act, draft, onClose }: { s: State; act: Act; draft: QuestDraft; onClose: () => void }) {
  const [title, setTitle] = useState(draft.title ?? '');
  const [areaId, setAreaId] = useState(draft.areaId);
  const [target, setTarget] = useState(String(draft.target ?? 1));
  const [unit, setUnit] = useState(draft.unit ?? '');
  const [xp, setXp] = useState(draft.xp ?? 15);
  const [days, setDays] = useState(draft.days ?? ALL_DAYS);
  const [adaptive, setAdaptive] = useState(draft.adaptive ?? false);
  const [tally, setTally] = useState(draft.tally ?? false);
  const n = Math.max(1, Math.round(Number(target) || 1));
  const auto = !!draft.auto;

  return (
    <Sheet visible onClose={onClose} title={draft.id ? 'Edit quest' : 'New quest'}>
      <Field value={title} onChangeText={setTitle} placeholder="Quest name" accessibilityLabel="Quest name" autoFocus={!draft.id} />

      <Label>Area</Label>
      <View style={st.wrap}>
        {s.areas.map((a) => (
          <Chip key={a.id} label={a.name} on={a.id === areaId} color={a.color} onPress={() => !auto && setAreaId(a.id)} />
        ))}
      </View>

      <Label>How much (1 = a simple check-off)</Label>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={target} onChangeText={setTarget} keyboardType="number-pad" accessibilityLabel="Target amount" style={{ width: 90 }} />
        <Field value={unit} onChangeText={setUnit} placeholder="unit, e.g. reps, min, pages" accessibilityLabel="Unit" style={{ flex: 1 }} autoCapitalize="none" />
      </View>

      <Label>XP reward</Label>
      <View style={st.wrap}>
        {[5, 10, 15, 25, 40].map((v) => (
          <Chip key={v} label={`+${v}`} on={xp === v} onPress={() => setXp(v)} />
        ))}
      </View>

      <Label>Days</Label>
      <View style={[st.row, { gap: 6 }]}>
        {DAY_LETTERS.map((d, i) => (
          <Pressable
            key={i}
            onPress={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
            accessibilityRole="button"
            accessibilityLabel={DAY_NAMES[i]}
            accessibilityState={{ selected: days.includes(i) }}
            style={[
              { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
              days.includes(i) && { backgroundColor: C.accent, borderColor: C.accent },
            ]}
          >
            <Text style={{ color: days.includes(i) ? C.bg : C.text, fontWeight: '700' }}>{d}</Text>
          </Pressable>
        ))}
      </View>

      {n > 1 && !auto && (
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.body}>Count one at a time</Text>
            <Text style={st.dim}>On: each tap adds 1, like glasses of water. Off: one tap completes it.</Text>
          </View>
          <Switch value={tally} onValueChange={setTally} accessibilityLabel="Count one at a time" trackColor={{ true: C.accent, false: C.line }} />
        </View>
      )}

      {n > 1 && (
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.body}>Adapt to me</Text>
            <Text style={st.dim}>A week of hits raises the amount 10%. Two misses in a row lower it.</Text>
          </View>
          <Switch value={adaptive} onValueChange={setAdaptive} accessibilityLabel="Adapt to me" trackColor={{ true: C.accent, false: C.line }} />
        </View>
      )}

      <Btn
        label="Save"
        disabled={!title.trim() || days.length === 0}
        onPress={() => {
          act((x) => saveQuest(x, { ...draft, title, areaId, target: n, unit: unit.trim(), xp, days, adaptive, tally }));
          onClose();
        }}
      />
      {draft.id && !auto && (
        <Btn
          label="Delete quest"
          kind="danger"
          onPress={() => {
            act((x) => deleteQuest(x, draft.id!));
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function AreaSheet({ s, act, draft, onClose }: { s: State; act: Act; draft: Partial<Area>; onClose: () => void }) {
  const [name, setName] = useState(draft.name ?? '');
  const [stat, setStat] = useState(draft.stat ?? '');
  const [color, setColor] = useState(draft.color ?? AREA_COLORS[0]);
  const [armed, setArmed] = useState(false);
  const canDelete = !!draft.id && draft.id !== 'tasks' && s.areas.length > 1;

  return (
    <Sheet visible onClose={onClose} title={draft.id ? 'Edit area' : 'New area'}>
      <Field value={name} onChangeText={setName} placeholder="Area, e.g. Study, Money, Sleep" accessibilityLabel="Area name" autoFocus={!draft.id} />
      <Field value={stat} onChangeText={setStat} placeholder="Stat it builds, e.g. Intellect" accessibilityLabel="Stat name" />
      <Label>Colour</Label>
      <View style={st.wrap}>
        {AREA_COLORS.map((c) => (
          <Pressable
            key={c}
            onPress={() => setColor(c)}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${c}`}
            accessibilityState={{ selected: c === color }}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 3, borderColor: c === color ? C.text : 'transparent' }}
          />
        ))}
      </View>
      <Btn
        label="Save"
        disabled={!name.trim()}
        onPress={() => {
          act((x) => saveArea(x, { id: draft.id, name: name.trim(), stat: stat.trim() || name.trim(), color }));
          onClose();
        }}
      />
      {canDelete && (
        <Btn
          label={armed ? 'Tap again: deletes the area and its quests' : 'Delete area'}
          kind="danger"
          onPress={() => (armed ? (act((x) => deleteArea(x, draft.id!)), onClose()) : setArmed(true))}
        />
      )}
    </Sheet>
  );
}
