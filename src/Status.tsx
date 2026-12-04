import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  MILESTONE_XP,
  RANKS,
  State,
  addDays,
  addMilestone,
  coreFor,
  deleteLog,
  deleteMilestone,
  fmtTime,
  grade,
  insights,
  isDone,
  levelFor,
  nextRank,
  onTime,
  parseDay,
  rankFor,
  toggleMilestone,
} from './game';
import { Act } from './store';
import { Bar, Btn, C, Check, Chip, Dot, F, Frame, GRADE_COLOR, Gauge, Group, Heading, Label, RankBadge, buzz, st } from './ui';

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function Status({ s, act }: { s: State; act: Act }) {
  const lv = levelFor(s.xp);
  const rank = rankFor(lv.level);
  const next = nextRank(lv.level);
  const top = Math.max(10, ...s.areas.map((a) => s.stats[a.id] ?? 0));

  const core = coreFor(s);
  const live = { day: s.day, done: core.filter((q) => isDone(s, q)).length, total: core.length };
  const byDay = new Map([...s.history, live].map((h) => [h.day, h]));
  const strip = Array.from({ length: 14 }, (_, i) => {
    const day = addDays(s.day, i - 13);
    return { day, h: byDay.get(day) };
  });
  const week = Array.from({ length: 7 }, (_, i) => addDays(s.day, i - 6));

  const sleep = s.sleep[s.day];
  const sleepTarget = s.quests.find((q) => q.auto === 'sleep')?.target ?? 7;
  const kept = onTime(s);
  const nights = week.map((d) => onTime(s, d)).filter((o) => o.bed !== undefined);

  // Anything measured in an amount (reps, minutes, grams) gets a history row.
  const tracked = s.quests
    .filter((q) => !q.penaltyDay && q.auto !== 'todos' && (q.target > 1 || !!q.unit))
    .map((q) => {
      const past = s.records.filter((r) => r.questId === q.id);
      const today = s.progress[q.id] ?? 0;
      const amounts = week.map((d) => (d === s.day ? today : past.find((r) => r.day === d)?.amount ?? 0));
      return { q, today, best: Math.max(today, ...past.map((r) => r.amount)), amounts, color: s.areas.find((a) => a.id === q.areaId)?.color ?? C.accent };
    })
    .filter((t) => t.best > 0);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {/* Character sheet */}
      <Frame color={rank.color} style={{ alignItems: 'center', paddingVertical: 26, gap: 2 }}>
        <RankBadge rank={rank.rank} color={rank.color} size={128} />
        <Label color={rank.color} style={{ marginTop: 12, fontSize: 12, letterSpacing: 3 }}>
          Rank {rank.rank} · {rank.title}
        </Label>
        <Text style={[st.display, st.num, { fontSize: 44, letterSpacing: 1 }]}>LEVEL {lv.level}</Text>
        <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 14 }}>
          <Gauge value={lv.into / lv.need} segments={26} height={8} />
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

      {/* Rank ladder */}
      <View style={{ gap: 12, paddingHorizontal: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {RANKS.map((r, i) => (
            <View key={r.rank} style={{ flexDirection: 'row', alignItems: 'center', flex: i ? 1 : undefined }}>
              {i > 0 && <View style={{ flex: 1, height: 1, backgroundColor: lv.level >= r.min ? r.color : C.line }} />}
              <RankBadge rank={r.rank} color={r.color} size={r.rank === rank.rank ? 42 : 30} dim={lv.level < r.min} />
            </View>
          ))}
        </View>
        <Text style={[st.dim, st.num, { textAlign: 'center' }]}>
          {next ? `Rank ${next.rank} (${next.title}) unlocks at level ${next.min}. ${next.min - lv.level} levels to go.` : 'Top rank reached.'}
        </Text>
      </View>

      <Group>
        <View style={{ flexDirection: 'row' }}>
          <Cell label="Streak" value={`${s.streak}`} unit={s.streak === 1 ? 'day' : 'days'} />
          <Cell label="Best" value={`${s.bestStreak}`} unit={s.bestStreak === 1 ? 'day' : 'days'} divider />
          <Cell label="Total XP" value={s.xp.toLocaleString('en-US')} divider />
        </View>
      </Group>

      <Insights s={s} />

      <Milestones s={s} act={act} />

      <View style={sec}>
        <Heading>Attributes</Heading>
        <Group>
          {s.areas.map((a) => (
            <View key={a.id} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
              <View style={[st.row, { justifyContent: 'space-between' }]}>
                <View style={[st.row, { gap: 10 }]}>
                  <Dot color={a.color} />
                  <Text style={[st.h2, { fontSize: 13 }]}>{a.stat}</Text>
                  <Text style={st.dim}>{a.name}</Text>
                </View>
                <Text style={[st.display, st.num, { color: a.color, fontSize: 18 }]}>{s.stats[a.id] ?? 0}</Text>
              </View>
              <Bar value={(s.stats[a.id] ?? 0) / top} color={a.color} height={3} />
            </View>
          ))}
        </Group>
      </View>

      <View style={sec}>
        <Heading>Sleep</Heading>
        <View style={st.card}>
          {sleep ? (
            <View style={{ gap: 12 }}>
              <View style={[st.row, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
                <Text style={[st.display, st.num, { fontSize: 34, color: sleep.hours >= sleepTarget ? C.text : C.danger }]}>
                  {sleep.hours}
                  <Text style={{ fontFamily: 'System', color: C.dim, fontSize: 14, fontWeight: '600' }}> h last night</Text>
                </Text>
                <Label>{sleep.source === 'whoop' ? 'WHOOP' : 'Your entry'}</Label>
              </View>
              {sleep.bed != null && sleep.wake != null && (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Clock label="In bed" at={sleep.bed} target={s.settings.bedBy} ok={kept.bed} />
                  <Clock label="Up" at={sleep.wake} target={s.settings.wakeBy} ok={kept.wake} />
                </View>
              )}
              {sleep.performance != null && <Metric label="Sleep performance" value={sleep.performance} />}
              {sleep.recovery != null && <Metric label="Recovery" value={sleep.recovery} />}
            </View>
          ) : (
            <Text style={st.dim}>No sleep data for today. Connect WHOOP in the Quests tab, or tick the Sleep quest by hand.</Text>
          )}
          <MiniBars
            style={{ marginTop: 14 }}
            values={week.map((d) => s.sleep[d]?.hours ?? 0)}
            labels={week.map((d) => DAY_LETTER[parseDay(d).getDay()])}
            color="#9480CC"
            goal={sleepTarget}
          />
          {nights.length > 0 && (
            <Text style={[st.dim, st.num, { marginTop: 12 }]}>
              On schedule {nights.filter((o) => o.bed && o.wake).length} of the last {nights.length} tracked nights. Targets are in the Quests tab.
            </Text>
          )}
        </View>
      </View>

      {tracked.length > 0 && (
        <View style={sec}>
          <Heading>Training and records</Heading>
          <Group>
            {tracked.map(({ q, today, best, amounts, color }) => (
              <View key={q.id} style={[st.questRow, { alignItems: 'flex-end' }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={st.body}>{q.title}</Text>
                  <Text style={[st.dim, st.num]}>
                    Today {today} · Best {best} {q.unit}
                  </Text>
                </View>
                <MiniBars values={amounts} color={color} goal={q.target} style={{ width: 96 }} />
              </View>
            ))}
          </Group>
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>Bars are the last 7 days. A full-height bar met the target.</Text>
        </View>
      )}

      <View style={sec}>
        <Heading>Last 14 days</Heading>
        <View style={[st.card, { gap: 10 }]}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {strip.map(({ day, h }, i) => {
              const g = h ? grade(h.done, h.total) : '-';
              const today = i === 13;
              return (
                <View key={day} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                  <View
                    accessibilityLabel={h ? `${day}: ${h.done} of ${h.total}, grade ${g}` : `${day}: no data`}
                    style={{
                      alignSelf: 'stretch',
                      aspectRatio: 0.72,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: h && !today ? GRADE_COLOR[g] : 'transparent',
                      borderWidth: today ? 1.5 : h ? 0 : StyleSheet_hair,
                      borderColor: today ? GRADE_COLOR[g] : C.line,
                    }}
                  >
                    <Text style={{ fontFamily: F.black, color: today ? GRADE_COLOR[g] : C.bg, fontSize: 10 }}>{h ? g : ''}</Text>
                  </View>
                  <Text style={{ color: today ? C.text : C.dim, fontSize: 10, fontWeight: '700' }}>{DAY_LETTER[parseDay(day).getDay()]}</Text>
                </View>
              );
            })}
          </View>
          <Text style={st.dim}>S is a cleared day. The outlined box is today so far.</Text>
        </View>
      </View>

      <View style={sec}>
        <Heading>Activity log</Heading>
        {s.logs.length === 0 ? (
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>Nothing logged yet. Use the Log button on the Today tab.</Text>
        ) : (
          <Group>
            {s.logs.slice(0, 15).map((l) => {
              const a = s.areas.find((x) => x.id === l.areaId);
              return (
                <View key={l.id} style={st.questRow}>
                  <Dot color={l.xp < 0 ? C.danger : a?.color ?? C.dim} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.body}>{l.title}</Text>
                    <Text style={st.dim}>
                      {l.day === s.day ? 'Today' : l.day}
                      {a ? ` · ${a.name}` : ''}
                    </Text>
                  </View>
                  <Text style={[st.num, { color: l.xp < 0 ? C.danger : C.accent, fontWeight: '700' }]}>{l.xp < 0 ? `−${-l.xp}` : `+${l.xp}`}</Text>
                  <Pressable onPress={() => act((x) => deleteLog(x, l.id))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${l.title}`}>
                    <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
                  </Pressable>
                </View>
              );
            })}
          </Group>
        )}
      </View>
    </ScrollView>
  );
}

const StyleSheet_hair = 1;
const sec = { gap: 10, marginTop: 6 } as const;

function Cell({ label, value, unit, divider }: { label: string; value: string; unit?: string; divider?: boolean }) {
  return (
    <View style={[{ flex: 1, padding: 14, gap: 4 }, divider && { borderLeftWidth: 1, borderLeftColor: C.line }]}>
      <Text style={[st.display, st.num, { fontSize: 22 }]}>
        {value}
        {unit ? <Text style={{ fontFamily: 'System', color: C.dim, fontSize: 12, fontWeight: '600' }}> {unit}</Text> : null}
      </Text>
      <Label>{label}</Label>
    </View>
  );
}

/** What the closed days say about levelling: pace, when the next level and rank land, strong and weak spots. */
function Insights({ s }: { s: State }) {
  const i = insights(s);
  const days = (n: number) => (n === 1 ? 'about 1 day' : `about ${n} days`);
  const pct = (r: number) => `${Math.round(r * 100)}%`;
  const rows: [string, string][] = [];
  if (i.days) {
    const trend = i.change === undefined ? '' : i.change >= 0 ? `, up ${i.change}% on the week before` : `, down ${-i.change}% on the week before`;
    rows.push(['Pace', `${i.pace} XP a day over the last ${i.of} ${i.of === 1 ? 'day' : 'days'}${trend}.`]);
    rows.push(['Next level', i.levelIn ? `${i.toLevel} XP away: ${days(i.levelIn)} at this pace.` : `${i.toLevel} XP away. Clear a day to get an estimate.`]);
    if (i.rank && i.rankIn) rows.push([`Rank ${i.rank.rank}`, `${i.toRank.toLocaleString('en-US')} XP away: ${days(i.rankIn)} at this pace.`]);
    const spread = i.bestDay && i.worstDay ? ` Strongest on ${i.bestDay.name}s (${pct(i.bestDay.rate)}), weakest on ${i.worstDay.name}s (${pct(i.worstDay.rate)}).` : '';
    rows.push(['Days kept', `${i.cleared} of the last ${i.of} ${i.of === 1 ? 'day' : 'days'}.${spread}`]);
  }
  if (i.strong && i.weak) rows.push(['Attributes', `${i.strong.stat} leads at ${i.strong.value}. ${i.weak.stat} is furthest behind at ${i.weak.value}: finish one ${i.weak.name} quest a day to close it.`]);
  return (
    <View style={sec}>
      <Heading>Insights</Heading>
      {rows.length === 0 ? (
        <Text style={[st.dim, { paddingHorizontal: 4 }]}>Insights appear after your first full day: your XP pace, and when the next level and rank land.</Text>
      ) : (
        <Group>
          {rows.map(([label, text]) => (
            <View key={label} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 5 }}>
              <Label>{label}</Label>
              <Text style={[st.body, st.num]}>{text}</Text>
            </View>
          ))}
        </Group>
      )}
    </View>
  );
}

/** Big one-off goals. Tick one when it is reached; it pays its XP once. */
function Milestones({ s, act }: { s: State; act: Act }) {
  const [title, setTitle] = useState('');
  const [xp, setXp] = useState(MILESTONE_XP[0]);
  const add = () => {
    act((x) => addMilestone(x, title, xp));
    setTitle('');
  };
  return (
    <View style={sec}>
      <Heading right={<Text style={[st.dim, st.num, { fontWeight: '700' }]}>{s.milestones.filter((m) => m.doneOn).length} / {s.milestones.length}</Text>}>
        Milestones
      </Heading>
      <Group>
        {s.milestones.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => (buzz(true), act((x) => toggleMilestone(x, m.id)))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!m.doneOn }}
            accessibilityLabel={m.title}
            style={({ pressed }) => [st.questRow, pressed && { backgroundColor: C.raised }]}
          >
            <Check done={!!m.doneOn} color={C.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[st.body, !!m.doneOn && { color: C.dim }]}>{m.title}</Text>
              {!!m.doneOn && <Text style={st.dim}>Reached {m.doneOn}</Text>}
            </View>
            <Text style={[st.num, { color: m.doneOn ? C.dim : C.accent, fontWeight: '700' }]}>+{m.xp}</Text>
            <Pressable onPress={() => act((x) => deleteMilestone(x, m.id))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${m.title}`}>
              <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
            </Pressable>
          </Pressable>
        ))}
        <View style={{ padding: 12, gap: 10 }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="A big goal, e.g. 20 push-ups in one set"
            placeholderTextColor={C.dim}
            selectionColor={C.accent}
            returnKeyType="done"
            onSubmitEditing={add}
            accessibilityLabel="New milestone"
            style={[st.field, { borderWidth: 0, backgroundColor: C.raised }]}
          />
          <View style={[st.row, { gap: 8 }]}>
            {MILESTONE_XP.map((v) => (
              <Chip key={v} label={`+${v}`} on={xp === v} onPress={() => setXp(v)} />
            ))}
            <View style={{ flex: 1 }} />
            <Btn label="Add" onPress={add} disabled={!title.trim()} style={{ minHeight: 40, paddingHorizontal: 16 }} />
          </View>
        </View>
      </Group>
    </View>
  );
}

function Clock({ label, at, target, ok }: { label: string; at: number; target: number; ok?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[st.display, st.num, { fontSize: 20, color: ok ? C.text : C.danger }]}>{fmtTime(at)}</Text>
      <Label>
        {label} · target {fmtTime(target)}
      </Label>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  const color = value >= 67 ? '#5FA883' : value >= 34 ? C.accent : C.danger;
  return (
    <View style={{ gap: 6 }}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Text style={st.dim}>{label}</Text>
        <Text style={[st.num, { color, fontWeight: '800' }]}>{Math.round(value)}%</Text>
      </View>
      <Bar value={value / 100} color={color} height={3} />
    </View>
  );
}

/** Seven small bars. Height is relative to the goal, capped at full height. */
export function MiniBars({ values, labels, color, goal, style }: { values: number[]; labels?: string[]; color: string; goal: number; style?: object }) {
  const H = 34;
  return (
    <View style={[{ flexDirection: 'row', gap: 4, alignItems: 'flex-end' }, style]}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <View style={{ alignSelf: 'stretch', height: H, justifyContent: 'flex-end', backgroundColor: C.raised }}>
            <View style={{ height: Math.round(H * Math.min(1, v / (goal || 1))), backgroundColor: v >= goal ? color : `${color}88` }} />
          </View>
          {labels && <Text style={{ color: i === values.length - 1 ? C.text : C.dim, fontSize: 10, fontWeight: '700' }}>{labels[i]}</Text>}
        </View>
      ))}
    </View>
  );
}
