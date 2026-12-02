import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SPEND_CATEGORIES, State, addDays, addExpense, deleteExpense, fmtMoney, parseDay, setBudget, spendSummary } from './game';
import { MiniBars } from './Status';
import { Act } from './store';
import { Banner, Bar, Btn, C, Chip, Field, Frame, Gauge, Group, Heading, Label, Sheet, buzz, st } from './ui';

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const GOLD = '#C8A55A';

export function Money({ s, act }: { s: State; act: Act }) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(SPEND_CATEGORIES[0]);
  const [note, setNote] = useState('');
  const [budgetOpen, setBudgetOpen] = useState(false);

  const m = spendSummary(s);
  const $ = (n: number) => fmtMoney(s, n);
  const value = Number(amount.replace(',', '.'));
  const leftToday = m.allowance - m.today;
  const week = Array.from({ length: 7 }, (_, i) => addDays(s.day, i - 6));
  const perDay = week.map((d) => s.spend.filter((e) => e.day === d).reduce((n, e) => n + e.amount, 0));
  const monthRows = s.spend.filter((e) => e.day.slice(0, 7) === s.day.slice(0, 7));
  const daysIn = parseDay(s.day).getDate();
  const loggedDays = new Set(monthRows.map((e) => e.day));
  const zeroDays = [...loggedDays].filter((d) => monthRows.filter((e) => e.day === d).every((e) => e.amount === 0)).length;
  const recent = [...s.spend].reverse().slice(0, 25);

  const log = () => {
    buzz(true);
    act((x) => addExpense(x, value, category, note));
    setAmount('');
    setNote('');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={st.h1}>Money</Text>

      {/* The one number that matters today */}
      <Frame color={m.budget && leftToday < 0 ? C.danger : GOLD} style={{ gap: 12 }}>
        {m.budget ? (
          <>
            <Label color={leftToday < 0 ? C.danger : GOLD} style={{ letterSpacing: 3 }}>
              {leftToday < 0 ? 'Over today’s allowance' : 'Safe to spend today'}
            </Label>
            <Text style={[st.display, st.num, { fontSize: 44, color: leftToday < 0 ? C.danger : C.text }]}>{$(leftToday)}</Text>
            <Gauge value={m.spent / m.budget} color={m.left < 0 ? C.danger : GOLD} segments={26} height={8} />
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Text style={[st.dim, st.num]}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{$(m.spent)}</Text> of {$(m.budget)} this month
              </Text>
              <Text style={[st.dim, st.num]}>
                {m.left < 0 ? `${$(-m.left)} over` : `${$(m.left)} left`} · {m.daysLeft} {m.daysLeft === 1 ? 'day' : 'days'}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Label color={GOLD} style={{ letterSpacing: 3 }}>
              Spent this month
            </Label>
            <Text style={[st.display, st.num, { fontSize: 44 }]}>{$(m.spent)}</Text>
          </>
        )}
        <Pressable onPress={() => setBudgetOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Set monthly budget">
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 14 }}>{m.budget ? 'Edit budget' : 'Set a budget'}</Text>
        </Pressable>
      </Frame>

      {!m.budget && (
        <Banner actions={[{ label: 'Set my budget', primary: true, onPress: () => setBudgetOpen(true) }]}>
          Set what you can spend in a month. The app then tells you each morning what is safe to spend that day.
        </Banner>
      )}

      {/* Log spending */}
      <Group>
        <View style={{ padding: 12, gap: 10 }}>
          <View style={[st.row, { gap: 8 }]}>
            <Field value={amount} onChangeText={setAmount} placeholder={`${s.money.symbol}0`} keyboardType="decimal-pad" accessibilityLabel="Amount spent" style={{ width: 110, fontSize: 18, fontWeight: '700' }} />
            <Field value={note} onChangeText={setNote} placeholder="On what? (optional)" accessibilityLabel="Note" style={{ flex: 1 }} />
          </View>
          <View style={st.wrap}>
            {SPEND_CATEGORIES.map((c) => (
              <Chip key={c} label={c} on={category === c} color={GOLD} onPress={() => setCategory(c)} />
            ))}
          </View>
          <View style={[st.row, { gap: 8 }]}>
            <Btn label="Log it" onPress={log} disabled={!(value > 0)} style={{ flex: 1 }} />
            {m.today === 0 && !loggedDays.has(s.day) && (
              <Btn label="Spent nothing" kind="ghost" onPress={() => (buzz(), act((x) => addExpense(x, 0, 'Other', 'No spending today')))} />
            )}
          </View>
        </View>
      </Group>

      {/* Habits */}
      {m.byCategory.length > 0 && (
        <View style={sec}>
          <Heading color={GOLD}>Where it went</Heading>
          <Group>
            {m.byCategory.map((c) => (
              <View key={c.category} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
                <View style={[st.row, { justifyContent: 'space-between' }]}>
                  <Text style={st.body}>{c.category}</Text>
                  <Text style={[st.num, { color: C.text, fontWeight: '700' }]}>
                    {$(c.amount)}
                    <Text style={{ color: C.dim, fontWeight: '600' }}>  {Math.round((c.amount / m.spent) * 100)}%</Text>
                  </Text>
                </View>
                <Bar value={c.amount / m.byCategory[0].amount} color={GOLD} height={3} />
              </View>
            ))}
          </Group>
          <View style={st.card}>
            <MiniBars values={perDay} labels={week.map((d) => DAY_LETTER[parseDay(d).getDay()])} color={GOLD} goal={m.allowance || Math.max(1, ...perDay)} />
            <Text style={[st.dim, st.num, { marginTop: 12 }]}>
              Last 7 days{m.budget ? ', a full bar is the daily allowance' : ''}. Average {$(Math.round((m.spent / daysIn) * 100) / 100)} a day this month
              {zeroDays ? `, ${zeroDays} no-spend ${zeroDays === 1 ? 'day' : 'days'}` : ''}.
            </Text>
          </View>
        </View>
      )}

      <View style={sec}>
        <Heading color={GOLD}>Recent</Heading>
        {recent.length === 0 ? (
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>Nothing logged yet. Logging also ticks the spending quest on the Today tab. You can also tell the System: “spent 12 on lunch”.</Text>
        ) : (
          <Group>
            {recent.map((e) => (
              <View key={e.id} style={st.questRow}>
                <View style={{ flex: 1 }}>
                  <Text style={st.body}>{e.note || e.category}</Text>
                  <Text style={st.dim}>
                    {e.day === s.day ? 'Today' : e.day} · {e.category}
                  </Text>
                </View>
                <Text style={[st.num, { color: e.amount ? C.text : C.dim, fontWeight: '700' }]}>{$(e.amount)}</Text>
                <Pressable onPress={() => act((x) => deleteExpense(x, e.id))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${e.note || e.category}`}>
                  <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
                </Pressable>
              </View>
            ))}
          </Group>
        )}
      </View>

      {budgetOpen && <BudgetSheet s={s} act={act} onClose={() => setBudgetOpen(false)} />}
    </ScrollView>
  );
}

const sec = { gap: 10, marginTop: 6 } as const;

function BudgetSheet({ s, act, onClose }: { s: State; act: Act; onClose: () => void }) {
  const [budget, setBudgetText] = useState(s.money.budget ? String(s.money.budget) : '');
  const [symbol, setSymbol] = useState(s.money.symbol);
  return (
    <Sheet visible onClose={onClose} title="Monthly budget">
      <Label>What you can spend in a month, after rent and fixed bills</Label>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={symbol} onChangeText={setSymbol} accessibilityLabel="Currency symbol" maxLength={3} autoCapitalize="none" style={{ width: 64, textAlign: 'center' }} />
        <Field value={budget} onChangeText={setBudgetText} placeholder="e.g. 900" keyboardType="decimal-pad" accessibilityLabel="Monthly budget" autoFocus style={{ flex: 1 }} />
      </View>
      <Text style={st.dim}>The first box is your currency symbol. Set the budget to 0 to turn the daily allowance off.</Text>
      <Btn
        label="Save"
        onPress={() => {
          act((x) => setBudget(x, Number(budget.replace(',', '.')) || 0, symbol));
          onClose();
        }}
      />
    </Sheet>
  );
}
