import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { DRINK_MENU, State, addDrinks, deleteFood, drinkSummary, parseDay } from './game';
import { estimateDrinks } from './ai';
import { getSecret } from './secrets';
import { MiniBars } from './Status';
import { Act } from './store';
import { Btn, C, Chip, Field, Group, Heading, Label, buzz, st } from './ui';

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const ALE = '#D08B3C';

/** Food tab: the bar tab. One tap is one drink; its calories count toward the day. */
export function Tavern({ s, act }: { s: State; act: Act }) {
  const [text, setText] = useState('');
  const [kcal, setKcal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const d = drinkSummary(s);
  const pour = (drinks: Parameters<typeof addDrinks>[1]) => (buzz(), act((x) => addDrinks(x, drinks)));

  // Typed drink: with calories it is logged as it is, without them the AI works them out.
  const order = async () => {
    setError('');
    if (Number(kcal) > 0) {
      pour([{ name: text, kcal: Number(kcal) }]);
    } else {
      setBusy(true);
      try {
        pour(await estimateDrinks(text.trim(), await getSecret('claude_key')));
      } catch (e) {
        setError(`${e instanceof Error ? e.message : 'Something went wrong.'} Or type the calories yourself in the kcal box.`);
        return;
      } finally {
        setBusy(false);
      }
    }
    setText('');
    setKcal('');
  };

  return (
    <View style={{ gap: 10, marginTop: 14 }}>
      <Heading
        color={ALE}
        right={
          <Text style={[st.dim, st.num, { fontWeight: '700' }]}>
            {d.today} today · {d.kcal} kcal
          </Text>
        }
      >
        The Tavern
      </Heading>
      <Group>
        <View style={{ padding: 12, gap: 10 }}>
          <View style={st.wrap}>
            {DRINK_MENU.map((m) => (
              <Chip key={m.name} label={`${m.name} · ${m.kcal}`} on={false} color={ALE} onPress={() => pour([m])} />
            ))}
          </View>
          {d.yours.length > 0 && (
            <>
              <Label>Your drinks</Label>
              <View style={st.wrap}>
                {d.yours.map((m) => (
                  <Chip key={m.name} label={`${m.name} · ${m.kcal}`} on={false} color={ALE} onPress={() => pour([m])} />
                ))}
              </View>
            </>
          )}
          <View style={[st.row, { gap: 8 }]}>
            <Field
              value={text}
              onChangeText={setText}
              placeholder="e.g. whiskey sour, 2 espresso martinis"
              returnKeyType="done"
              onSubmitEditing={() => text.trim() && !busy && order()}
              accessibilityLabel="What you drank"
              style={{ flex: 1, minWidth: 0 }}
            />
            <Field value={kcal} onChangeText={setKcal} placeholder="kcal" keyboardType="number-pad" accessibilityLabel="Calories, optional" style={{ width: 68, textAlign: 'center' }} />
            <Btn label={busy ? '…' : 'Add'} onPress={order} disabled={busy || !text.trim()} style={{ minHeight: 46, paddingHorizontal: 16 }} />
          </View>
          {busy && <ActivityIndicator color={ALE} />}
          <Text style={st.dim}>Type any drink and the AI works out its calories. It then joins your drinks for one tap next time. Fill in kcal to skip the AI.</Text>
          {!!error && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
        </View>
        {d.rows.map((r) => (
          <View key={r.name} style={st.questRow}>
            <Text style={[st.display, st.num, { color: ALE, fontSize: 18, minWidth: 34 }]}>×{r.n}</Text>
            <Text style={[st.body, { flex: 1 }]}>{r.name}</Text>
            <Text style={[st.dim, st.num]}>{r.kcal} kcal</Text>
            <Pressable onPress={() => act((x) => deleteFood(x, r.lastId))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Take one ${r.name} off`}>
              <Text style={{ color: C.dim, fontSize: 24, paddingLeft: 6 }}>−</Text>
            </Pressable>
          </View>
        ))}
      </Group>
      {d.usual && (
        <View style={st.card}>
          <MiniBars values={d.week} labels={d.days.map((day) => DAY_LETTER[parseDay(day).getDay()])} color={ALE} goal={Math.max(1, ...d.week)} />
          <Text style={[st.dim, st.num, { marginTop: 12 }]}>
            Last 7 days: {d.weekTotal} {d.weekTotal === 1 ? 'drink' : 'drinks'}, {d.weekKcal.toLocaleString('en-US')} kcal, {d.dryDays} dry {d.dryDays === 1 ? 'day' : 'days'}. The usual: {d.usual.name} ({d.usual.n} in 30 days).
          </Text>
        </View>
      )}
    </View>
  );
}
