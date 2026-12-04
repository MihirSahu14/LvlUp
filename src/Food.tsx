import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ACTIVITY, MEALS, Profile, State, addFood, deleteFood, foodTotals, saveProfile, targetsFor, toggleFavorite } from './game';
import { FoodItem, estimateMeal } from './ai';
import { MealPlan } from './Plan';
import { Tavern } from './Tavern';
import { pickPhoto } from './photo';
import { getSecret } from './secrets';
import { Act } from './store';
import { Banner, Btn, C, Chip, Field, Gauge, Group, Heading, Label, Sheet, buzz, st } from './ui';

const mealNow = () => {
  const h = new Date().getHours();
  return h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3;
};
const blank = (): FoodItem => ({ name: '', kcal: 0, protein: 0, carbs: 0, fat: 0 });

export function Food({ s, act }: { s: State; act: Act }) {
  const [text, setText] = useState('');
  const [meal, setMeal] = useState(mealNow);
  const [draft, setDraft] = useState<FoodItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    getSecret('claude_key').then((k) => setHasKey(!!k));
  }, []);

  const eaten = foodTotals(s);
  const goal = s.profile ? targetsFor(s.profile) : null;
  const today = s.food.filter((f) => f.day === s.day);
  const isFav = (name: string) => s.favorites.some((f) => f.name.toLowerCase() === name.toLowerCase());

  // From the text alone, or from a photo with the text as extra detail ("large portion").
  const estimate = async (withPhoto = false) => {
    setError('');
    try {
      const photo = withPhoto ? await pickPhoto() : undefined;
      if (withPhoto && !photo) return;
      setBusy(true);
      setDraft(await estimateMeal(text.trim(), await getSecret('claude_key'), photo ?? undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Enter the numbers by hand.');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!draft) return;
    buzz(true);
    act((x) => addFood(x, meal, draft));
    setDraft(null);
    setText('');
  };

  const edit = (i: number, patch: Partial<FoodItem>) => setDraft((d) => d && d.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const draftKcal = draft?.reduce((n, it) => n + (Number(it.kcal) || 0), 0) ?? 0;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={st.h1}>Food</Text>

      {/* Today against targets */}
      <View style={[st.card, { gap: 14 }]}>
        <Meter label="Calories" value={eaten.kcal} target={goal?.kcal} unit="kcal" color={C.accent} />
        <Meter label="Protein" value={eaten.protein} target={goal?.protein} unit="g" color="#5FA883" />
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Text style={[st.dim, st.num]}>
            Carbs <Text style={{ color: C.text, fontWeight: '700' }}>{eaten.carbs} g</Text>
            {'    '}Fat <Text style={{ color: C.text, fontWeight: '700' }}>{eaten.fat} g</Text>
          </Text>
          <Pressable onPress={() => setProfileOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit body stats and targets">
            <Text style={{ color: C.accent, fontWeight: '700', fontSize: 14 }}>{goal ? 'Edit targets' : 'Set targets'}</Text>
          </Pressable>
        </View>
      </View>

      {!goal && (
        <Banner actions={[{ label: 'Set my targets', primary: true, onPress: () => setProfileOpen(true) }]}>
          Enter your height, weight and age once. The app works out your daily calories and protein for building muscle.
        </Banner>
      )}

      {/* Log a meal */}
      <Group>
        <View style={{ padding: 12, gap: 10 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="What did you eat? e.g. 2 eggs, toast with butter, coffee with milk"
            placeholderTextColor={C.dim}
            selectionColor={C.accent}
            multiline
            accessibilityLabel="Describe what you ate"
            style={[st.field, { borderWidth: 0, backgroundColor: C.raised, minHeight: 76, paddingTop: 12, textAlignVertical: 'top' }]}
          />
          <View style={st.wrap}>
            {MEALS.map((m, i) => (
              <Chip key={m} label={m} on={meal === i} onPress={() => setMeal(i)} />
            ))}
          </View>
          <View style={[st.row, { gap: 8 }]}>
            <Btn label={busy ? 'Estimating…' : 'Estimate with AI'} onPress={() => estimate()} disabled={busy || !hasKey || !text.trim()} style={{ flex: 1 }} />
            <Btn label="By hand" kind="ghost" onPress={() => (setError(''), setDraft([{ ...blank(), name: text.trim() }]))} disabled={busy} />
          </View>
          <Btn label="Estimate from a photo" kind="ghost" onPress={() => estimate(true)} disabled={busy || !hasKey} />
          {busy && <ActivityIndicator color={C.accent} />}
          {!hasKey && <Text style={st.dim}>AI estimates need a Claude API key. Add one in the Quests tab under Connections. “By hand” works without it.</Text>}
          {!!error && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
        </View>
      </Group>

      {s.favorites.length > 0 && !draft && (
        <View style={{ gap: 8 }}>
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>Favourites. One tap adds it to {MEALS[meal].toLowerCase()}.</Text>
          <View style={st.wrap}>
            {s.favorites.map((f) => (
              <Chip key={f.name} label={`${f.name} · ${f.kcal}`} on={false} onPress={() => (buzz(), act((x) => addFood(x, meal, [f])))} />
            ))}
          </View>
        </View>
      )}

      {/* Check before saving */}
      {draft && (
        <View style={{ gap: 8 }}>
          <Heading>Check the numbers</Heading>
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>These are estimates. Fix anything that looks off, then save.</Text>
          <Group>
            {draft.map((it, i) => (
              <View key={i} style={{ padding: 12, gap: 8 }}>
                <View style={[st.row, { gap: 8 }]}>
                  <Field value={it.name} onChangeText={(name) => edit(i, { name })} placeholder="Food" accessibilityLabel={`Food ${i + 1} name`} style={{ flex: 1 }} />
                  <Pressable onPress={() => setDraft(draft.filter((_, j) => j !== i))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove food ${i + 1}`}>
                    <Text style={{ color: C.dim, fontSize: 24, paddingHorizontal: 4 }}>×</Text>
                  </Pressable>
                </View>
                <View style={[st.row, { gap: 8 }]}>
                  <Num label="kcal" value={it.kcal} onChange={(kcal) => edit(i, { kcal })} />
                  <Num label="protein" value={it.protein} onChange={(protein) => edit(i, { protein })} />
                  <Num label="carbs" value={it.carbs} onChange={(carbs) => edit(i, { carbs })} />
                  <Num label="fat" value={it.fat} onChange={(fat) => edit(i, { fat })} />
                </View>
              </View>
            ))}
            <Pressable onPress={() => setDraft([...draft, blank()])} accessibilityRole="button" style={[st.questRow, { minHeight: 48 }]}>
              <Text style={{ color: C.accent, fontSize: 16, fontWeight: '700' }}>+ Add another food</Text>
            </Pressable>
          </Group>
          <View style={[st.row, { gap: 8 }]}>
            <Btn
              label={`Save to ${MEALS[meal].toLowerCase()}  ·  ${draftKcal} kcal`}
              onPress={save}
              disabled={!draft.some((d) => d.name.trim())}
              style={{ flex: 1 }}
            />
            <Btn label="Cancel" kind="ghost" onPress={() => setDraft(null)} />
          </View>
        </View>
      )}

      {/* Today's log */}
      {MEALS.map((m, i) => {
        const rows = today.filter((f) => f.meal === i);
        if (!rows.length) return null;
        return (
          <View key={m} style={{ gap: 8, marginTop: 8 }}>
            <Heading color="#5FA883" right={<Text style={[st.dim, st.num, { fontWeight: '700' }]}>{rows.reduce((n, f) => n + f.kcal, 0)} kcal</Text>}>
              {m}
            </Heading>
            <Group>
              {rows.map((f) => (
                <View key={f.id} style={st.questRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.body}>{f.name}</Text>
                    <Text style={[st.dim, st.num]}>
                      {f.kcal} kcal · {f.protein} g protein · {f.carbs} g carbs · {f.fat} g fat
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => act((x) => toggleFavorite(x, f))}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={isFav(f.name) ? `Remove ${f.name} from favourites` : `Save ${f.name} as favourite`}
                  >
                    <Text style={{ color: isFav(f.name) ? C.accent : C.dim, fontSize: 20, paddingHorizontal: 6 }}>{isFav(f.name) ? '★' : '☆'}</Text>
                  </Pressable>
                  <Pressable onPress={() => act((x) => deleteFood(x, f.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${f.name}`}>
                    <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 2 }}>×</Text>
                  </Pressable>
                </View>
              ))}
            </Group>
          </View>
        );
      })}
      {today.length === 0 && !draft && <Text style={[st.dim, { paddingHorizontal: 4 }]}>Nothing logged today. Logging a meal also ticks its quest on the Today tab.</Text>}

      <Tavern s={s} act={act} />

      <MealPlan s={s} act={act} />

      {profileOpen && <ProfileSheet s={s} act={act} onClose={() => setProfileOpen(false)} />}
    </ScrollView>
  );
}

function Meter({ label, value, target, unit, color }: { label: string; value: number; target?: number; unit: string; color: string }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={[st.row, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
        <Text style={[st.display, st.num, { fontSize: 22 }]}>
          {value.toLocaleString('en-US')}
          <Text style={{ fontFamily: 'System', color: C.dim, fontSize: 14, fontWeight: '600' }}>
            {target ? ` / ${target.toLocaleString('en-US')}` : ''} {unit}
          </Text>
        </Text>
        <Text style={st.dim}>
          {label}
          {target && value < target ? `, ${(target - value).toLocaleString('en-US')} to go` : target ? ', target hit' : ''}
        </Text>
      </View>
      <Gauge value={target ? value / target : 0} color={color} segments={24} />
    </View>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Field
        value={value ? String(value) : ''}
        onChangeText={(t) => onChange(Math.max(0, Math.round(Number(t.replace(/[^0-9.]/g, '')) || 0)))}
        placeholder="0"
        keyboardType="number-pad"
        accessibilityLabel={label}
        style={{ paddingHorizontal: 10, textAlign: 'center' }}
      />
      <Text style={[st.dim, { textAlign: 'center', fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const GOALS: { id: Profile['goal']; label: string }[] = [
  { id: 'bulk', label: 'Build muscle' },
  { id: 'keep', label: 'Stay the same' },
  { id: 'cut', label: 'Lose fat' },
];

function ProfileSheet({ s, act, onClose }: { s: State; act: Act; onClose: () => void }) {
  const p = s.profile;
  const [us, setUs] = useState(false);
  const [sex, setSex] = useState<Profile['sex']>(p?.sex ?? 'm');
  const [age, setAge] = useState(p ? String(p.age) : '');
  const [weight, setWeight] = useState(p ? String(p.weightKg) : '');
  const [height, setHeight] = useState(p ? String(p.heightCm) : '');
  const [inches, setInches] = useState('');
  const [activity, setActivity] = useState(p?.activity ?? 1);
  const [goal, setGoal] = useState<Profile['goal']>(p?.goal ?? 'bulk');

  const n = (t: string) => Number(t) || 0;
  const profile: Profile = {
    sex,
    age: Math.round(n(age)),
    weightKg: Math.round((us ? n(weight) * 0.4536 : n(weight)) * 10) / 10,
    heightCm: Math.round(us ? (n(height) * 12 + n(inches)) * 2.54 : n(height)),
    activity,
    goal,
  };
  const valid = profile.age >= 13 && profile.age <= 100 && profile.weightKg >= 30 && profile.weightKg <= 300 && profile.heightCm >= 120 && profile.heightCm <= 230;
  const t = valid ? targetsFor(profile) : null;

  // Switching units converts what is already typed.
  const switchUnits = (toUs: boolean) => {
    if (toUs === us) return;
    if (toUs) {
      const totalIn = n(height) / 2.54;
      setWeight(n(weight) ? String(Math.round(n(weight) / 0.4536)) : '');
      setHeight(n(height) ? String(Math.floor(totalIn / 12)) : '');
      setInches(n(height) ? String(Math.round(totalIn % 12)) : '');
    } else {
      setWeight(n(weight) ? String(Math.round(n(weight) * 0.4536)) : '');
      setHeight(n(height) ? String(Math.round((n(height) * 12 + n(inches)) * 2.54)) : '');
    }
    setUs(toUs);
  };

  return (
    <Sheet visible onClose={onClose} title="Your targets">
      <View style={st.wrap}>
        <Chip label="Metric (kg, cm)" on={!us} onPress={() => switchUnits(false)} />
        <Chip label="US (lb, ft)" on={us} onPress={() => switchUnits(true)} />
      </View>
      <View style={st.wrap}>
        <Chip label="Male" on={sex === 'm'} onPress={() => setSex('m')} />
        <Chip label="Female" on={sex === 'f'} onPress={() => setSex('f')} />
      </View>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={age} onChangeText={setAge} placeholder="Age" keyboardType="number-pad" accessibilityLabel="Age" style={{ flex: 1 }} />
        <Field value={weight} onChangeText={setWeight} placeholder={us ? 'Weight (lb)' : 'Weight (kg)'} keyboardType="decimal-pad" accessibilityLabel="Weight" style={{ flex: 1 }} />
      </View>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={height} onChangeText={setHeight} placeholder={us ? 'Height (ft)' : 'Height (cm)'} keyboardType="number-pad" accessibilityLabel="Height" style={{ flex: 1 }} />
        {us && <Field value={inches} onChangeText={setInches} placeholder="in" keyboardType="number-pad" accessibilityLabel="Height inches" style={{ flex: 1 }} />}
      </View>
      <Label>Day-to-day activity</Label>
      <View style={st.wrap}>
        {ACTIVITY.map((a, i) => (
          <Chip key={a} label={a} on={activity === i} onPress={() => setActivity(i)} />
        ))}
      </View>
      <Label>Goal</Label>
      <View style={st.wrap}>
        {GOALS.map((g) => (
          <Chip key={g.id} label={g.label} on={goal === g.id} onPress={() => setGoal(g.id)} />
        ))}
      </View>
      <Text style={[st.body, st.num]}>
        {t
          ? `You burn about ${t.burn.toLocaleString('en-US')} kcal a day. Target: ${t.kcal.toLocaleString('en-US')} kcal and ${t.protein} g protein.`
          : 'Fill in age, weight and height to see your targets.'}
      </Text>
      <Text style={st.dim}>A standard estimate (Mifflin-St Jeor), not medical advice. You can still change the numbers on the Protein and Calories quests.</Text>
      <Btn
        label="Save targets"
        disabled={!valid}
        onPress={() => {
          act((x) => saveProfile(x, profile));
          onClose();
        }}
      />
    </Sheet>
  );
}
