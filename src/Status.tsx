import { Pressable, ScrollView, Text, View } from 'react-native';
import { State, addDays, deleteLog, grade, isDone, levelFor, nextRank, questsFor, rankFor } from './game';
import { Act } from './store';
import { Bar, C, Card, Label, st } from './ui';

const GRADE_COLOR: Record<string, string> = { S: '#FFD24A', A: '#FF8A3D', B: '#B48CFF', C: '#5AA9FF', D: '#5BD68A', E: '#8B8FA3', '-': '#2A2D3A' };

export function Status({ s, act }: { s: State; act: Act }) {
  const lv = levelFor(s.xp);
  const rank = rankFor(lv.level);
  const next = nextRank(lv.level);
  const top = Math.max(10, ...s.areas.map((a) => s.stats[a.id] ?? 0));

  const qs = questsFor(s);
  const live = { day: s.day, done: qs.filter((q) => isDone(s, q)).length, total: qs.length };
  const byDay = new Map([...s.history, live].map((h) => [h.day, h]));
  const strip = Array.from({ length: 14 }, (_, i) => byDay.get(addDays(s.day, i - 13)));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}>
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
        <View
          style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            borderWidth: 3,
            borderColor: rank.color,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 6,
          }}
        >
          <Text style={{ color: rank.color, fontSize: 48, fontWeight: '900' }}>{rank.rank}</Text>
        </View>
        <Label color={rank.color}>
          Rank {rank.rank} · {rank.title}
        </Label>
        <Text style={[st.h1, st.num, { fontSize: 34 }]}>Level {lv.level}</Text>
        <View style={{ alignSelf: 'stretch', gap: 6, marginTop: 8 }}>
          <Bar value={lv.into / lv.need} height={8} />
          <Text style={[st.dim, st.num, { textAlign: 'center' }]}>
            {lv.need - lv.into} XP to level {lv.level + 1}
            {next ? `  ·  Rank ${next.rank} at level ${next.min}` : ''}
          </Text>
        </View>
      </Card>

      <View style={[st.row, { gap: 10 }]}>
        <Tile label="Streak" value={s.streak} />
        <Tile label="Best" value={s.bestStreak} />
        <Tile label="Total XP" value={s.xp} />
      </View>

      <Card style={{ gap: 14 }}>
        <Label>Stats</Label>
        {s.areas.map((a) => (
          <View key={a.id} style={{ gap: 6 }}>
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Text style={st.body}>
                {a.stat} <Text style={st.dim}>· {a.name}</Text>
              </Text>
              <Text style={[st.body, st.num, { fontWeight: '800', color: a.color }]}>{s.stats[a.id] ?? 0}</Text>
            </View>
            <Bar value={(s.stats[a.id] ?? 0) / top} color={a.color} />
          </View>
        ))}
      </Card>

      <Card style={{ gap: 12 }}>
        <Label>Last 14 days</Label>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {strip.map((h, i) => {
            const g = h ? grade(h.done, h.total) : '-';
            return (
              <View
                key={i}
                accessibilityLabel={h ? `${h.day}: ${h.done} of ${h.total}, grade ${g}` : 'No data'}
                style={{
                  flex: 1,
                  aspectRatio: 0.8,
                  borderRadius: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: h ? GRADE_COLOR[g] : 'transparent',
                  borderWidth: i === 13 ? 2 : 1,
                  borderColor: i === 13 ? C.text : h ? GRADE_COLOR[g] : C.line,
                }}
              >
                <Text style={{ color: C.bg, fontWeight: '900', fontSize: 12 }}>{h ? g : ''}</Text>
              </View>
            );
          })}
        </View>
        <Text style={st.dim}>S is a cleared day. The outlined box is today so far.</Text>
      </Card>

      <Card style={{ gap: 10 }}>
        <Label>Activity log</Label>
        {s.logs.length === 0 && <Text style={st.dim}>Nothing logged yet. Use “Log anything” on the Today tab.</Text>}
        {s.logs.slice(0, 15).map((l) => {
          const a = s.areas.find((x) => x.id === l.areaId);
          return (
            <View key={l.id} style={[st.row, { minHeight: 40 }]}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: a?.color ?? C.dim }} />
              <View style={{ flex: 1 }}>
                <Text style={st.body}>{l.title}</Text>
                <Text style={st.dim}>
                  {l.day === s.day ? 'Today' : l.day}
                  {a ? ` · ${a.name}` : ''}
                </Text>
              </View>
              <Text style={[st.num, { color: C.accent, fontWeight: '700' }]}>+{l.xp}</Text>
              <Pressable onPress={() => act((x) => deleteLog(x, l.id))} hitSlop={10} accessibilityLabel={`Delete ${l.title}`}>
                <Text style={{ color: C.dim, fontSize: 20, paddingLeft: 4 }}>×</Text>
              </Pressable>
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <Card style={{ flex: 1, padding: 12, gap: 4 }}>
      <Label>{label}</Label>
      <Text style={[st.num, { color: C.text, fontSize: 22, fontWeight: '800' }]}>{value}</Text>
    </Card>
  );
}
