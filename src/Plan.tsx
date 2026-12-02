import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { MEALS, State, addDays, addGrocery, clearGot, deletePlanned, eatPlanned, parseDay, setPlan, toggleGrocery } from './game';
import { planMeals } from './ai';
import { getSecret } from './secrets';
import { Act } from './store';
import { Btn, C, Check, Chip, Group, Heading, buzz, st } from './ui';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const GREEN = '#5FA883';

/** Bottom of the Food tab: an AI meal plan for the next days, and the grocery list that goes with it. */
export function MealPlan({ s, act }: { s: State; act: Act }) {
  const [notes, setNotes] = useState('');
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [item, setItem] = useState('');

  const planDays = [...new Set(s.plan.map((p) => p.day))].sort();
  const dayName = (d: string) => (d === s.day ? 'Today' : d === addDays(s.day, 1) ? 'Tomorrow' : DAY_NAMES[parseDay(d).getDay()]);
  const toBuy = s.groceries.filter((g) => !g.got).length;

  const make = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await planMeals(days, notes, s, await getSecret('claude_key'));
      buzz(true);
      act((x) => setPlan(x, out.meals, out.groceries));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const addItem = () => {
    act((x) => addGrocery(x, item));
    setItem('');
  };

  return (
    <>
      <View style={{ gap: 10, marginTop: 14 }}>
        <Heading color={GREEN}>Meal plan</Heading>
        <Group>
          <View style={{ padding: 12, gap: 10 }}>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything to know? e.g. vegetarian, cheap, I have rice and eggs at home, no fish"
              placeholderTextColor={C.dim}
              selectionColor={C.accent}
              multiline
              accessibilityLabel="Notes for the meal plan"
              style={[st.field, { borderWidth: 0, backgroundColor: C.raised, minHeight: 88, paddingTop: 12, textAlignVertical: 'top' }]}
            />
            <View style={[st.row, { gap: 8 }]}>
              {[3, 5, 7].map((d) => (
                <Chip key={d} label={`${d} days`} on={days === d} color={GREEN} onPress={() => setDays(d)} />
              ))}
            </View>
            <Btn label={busy ? 'Planning…' : s.plan.length ? 'Make a new plan' : 'Plan my meals'} onPress={make} disabled={busy} />
            {busy && <ActivityIndicator color={C.accent} />}
            <Text style={st.dim}>
              Built around your calorie and protein targets. {s.plan.length ? 'A new plan replaces this one and its grocery items.' : 'It also writes the grocery list below.'}
            </Text>
            {!!error && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
          </View>
        </Group>
      </View>

      {planDays.map((d) => {
        const rows = s.plan.filter((p) => p.day === d).sort((a, b) => a.meal - b.meal);
        return (
          <View key={d} style={{ gap: 8, marginTop: 8 }}>
            <Heading
              color={GREEN}
              right={
                <Text style={[st.dim, st.num, { fontWeight: '700' }]}>
                  {rows.reduce((n, p) => n + p.kcal, 0)} kcal · {rows.reduce((n, p) => n + p.protein, 0)} g
                </Text>
              }
            >
              {dayName(d)}
            </Heading>
            <Group>
              {rows.map((p) => (
                <View key={p.id} style={st.questRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[st.body, p.eaten && { color: C.dim }]}>{p.name}</Text>
                    <Text style={[st.dim, st.num]}>
                      {MEALS[p.meal]} · {p.kcal} kcal · {p.protein} g protein
                    </Text>
                  </View>
                  {p.eaten ? (
                    <Text style={{ color: GREEN, fontSize: 13, fontWeight: '700' }}>Logged</Text>
                  ) : (
                    <Pressable
                      onPress={() => (buzz(true), act((x) => eatPlanned(x, p.id)))}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Ate ${p.name}, add to today's food log`}
                      style={{ borderWidth: 1, borderColor: C.rule, borderRadius: 2, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' }}
                    >
                      <Text style={{ color: C.accent, fontSize: 13, fontWeight: '700' }}>Ate it</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={() => act((x) => deletePlanned(x, p.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${p.name} from the plan`}>
                    <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 2 }}>×</Text>
                  </Pressable>
                </View>
              ))}
            </Group>
          </View>
        );
      })}

      <View style={{ gap: 10, marginTop: 14 }}>
        <Heading color={GREEN} right={<Text style={[st.dim, st.num, { fontWeight: '700' }]}>{toBuy} to buy</Text>}>
          Groceries
        </Heading>
        <Group>
          {s.groceries.map((g) => (
            <Pressable
              key={g.id}
              onPress={() => (buzz(), act((x) => toggleGrocery(x, g.id)))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: g.got }}
              accessibilityLabel={`${g.name} ${g.qty}`}
              style={({ pressed }) => [st.questRow, pressed && { backgroundColor: C.raised }]}
            >
              <Check done={g.got} color={GREEN} />
              <Text style={[st.body, { flex: 1 }, g.got && { color: C.dim, textDecorationLine: 'line-through' }]}>{g.name}</Text>
              <Text style={[st.dim, st.num]}>{g.qty}</Text>
            </Pressable>
          ))}
          <View style={[st.row, { gap: 8, padding: 12 }]}>
            <TextInput
              value={item}
              onChangeText={setItem}
              placeholder="Add an item, e.g. Soap"
              placeholderTextColor={C.dim}
              selectionColor={C.accent}
              returnKeyType="done"
              onSubmitEditing={addItem}
              accessibilityLabel="New grocery item"
              style={[st.field, { flex: 1, borderWidth: 0, backgroundColor: C.raised }]}
            />
            <Btn label="Add" onPress={addItem} disabled={!item.trim()} style={{ minHeight: 46, paddingHorizontal: 16 }} />
          </View>
        </Group>
        {s.groceries.some((g) => g.got) && <Btn label="Clear bought items" kind="ghost" onPress={() => act(clearGot)} />}
      </View>
    </>
  );
}
