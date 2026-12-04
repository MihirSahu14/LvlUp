import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { readBill, reviewSpending } from './ai';
import { SPEND_CATEGORIES, State, addDays, addExpense, deleteExpense, fmtMoney, parseDay, setBudget, setMoneyPlan, setReview, spendSummary, spendable, upcomingFixed } from './game';
import { MailBox } from './Mail';
import { pickPhoto } from './photo';
import { getSecret } from './secrets';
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
  const [busy, setBusy] = useState(false);
  const [billNote, setBillNote] = useState(''); // what the bill reader has to say: an error, or "check it"
  const [billFailed, setBillFailed] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState('');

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
  const over = m.byCategory.filter((c) => c.limit && c.amount > c.limit);
  const fixed = upcomingFixed(s);
  const review = s.money.review;

  const runReview = async () => {
    setReviewing(true);
    setReviewError('');
    try {
      const out = await reviewSpending(s, await getSecret('claude_key'));
      act((x) => setReview(x, out.summary, out.cuts));
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setReviewing(false);
    }
  };

  const log = () => {
    buzz(true);
    act((x) => addExpense(x, value, category, note));
    setAmount('');
    setNote('');
    setBillNote('');
  };

  // A photo of a bill fills the form. Nothing is logged until the user has seen the amount and taps Log it.
  const scan = async () => {
    setBillNote('');
    setBillFailed(false);
    try {
      const key = await getSecret('claude_key');
      if (!key) throw new Error('Reading a bill needs a Claude API key. Add one in the Quests tab under Connections.');
      const photo = await pickPhoto();
      if (!photo) return;
      setBusy(true);
      const bill = await readBill(photo, key);
      setAmount(String(bill.total));
      setCategory(bill.category);
      setNote(bill.note);
      setBillNote('Read from the photo. Check the amount, then log it.');
    } catch (e) {
      setBillFailed(true);
      setBillNote(e instanceof Error ? e.message : 'Something went wrong. Type the amount instead.');
    } finally {
      setBusy(false);
    }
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
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 14 }}>{m.budget ? 'Edit money plan' : 'Set up my money plan'}</Text>
        </Pressable>
      </Frame>

      {!m.budget && (
        <Banner actions={[{ label: 'Set up my money plan', primary: true, onPress: () => setBudgetOpen(true) }]}>
          Enter your income, your fixed bills and what you want to save. The app works out the budget and tells you each morning what is safe to spend that day.
        </Banner>
      )}

      {over.length > 0 && (
        <Banner tone="danger">
          Over your limit this month: {over.map((c) => `${c.category} by ${$(Math.round((c.amount - c.limit) * 100) / 100)}`).join(', ')}.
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
          <Btn label={busy ? 'Reading the bill…' : 'Read a bill photo'} kind="ghost" onPress={scan} disabled={busy} />
          {busy && <ActivityIndicator color={GOLD} />}
          {!!billNote && <Text style={billFailed ? { color: C.danger, fontSize: 14, lineHeight: 20 } : st.dim}>{billNote}</Text>}
        </View>
        <MailBox s={s} act={act} kind="bills" />
      </Group>

      {fixed.length > 0 && (
        <View style={sec}>
          <Heading color={GOLD} right={<Text style={[st.dim, st.num, { fontWeight: '700' }]}>{$(fixed.reduce((n, f) => n + f.amount, 0))} a month</Text>}>
            Fixed bills
          </Heading>
          <Group>
            {fixed.map((f) => (
              <View key={f.id} style={st.questRow}>
                <View style={{ flex: 1 }}>
                  <Text style={st.body}>{f.name}</Text>
                  <Text style={[st.dim, f.inDays <= 3 && { color: GOLD, fontWeight: '700' }]}>{f.inDays === 0 ? 'Due today' : f.inDays === 1 ? 'Due tomorrow' : `Due in ${f.inDays} days`}</Text>
                </View>
                <Text style={[st.num, { color: C.text, fontWeight: '700' }]}>{$(f.amount)}</Text>
              </View>
            ))}
          </Group>
          <Text style={[st.dim, { paddingHorizontal: 4 }]}>Already taken out of your budget, so paying them does not touch “safe to spend”.</Text>
        </View>
      )}

      {/* Habits */}
      {m.byCategory.length > 0 && (
        <View style={sec}>
          <Heading color={GOLD}>Where it went</Heading>
          <Group>
            {m.byCategory.map((c) => (
              <View key={c.category} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
                <View style={[st.row, { justifyContent: 'space-between' }]}>
                  <Text style={st.body}>{c.category}</Text>
                  <Text style={[st.num, { color: c.limit && c.amount > c.limit ? C.danger : C.text, fontWeight: '700' }]}>
                    {$(c.amount)}
                    <Text style={{ color: C.dim, fontWeight: '600' }}>{c.limit ? ` of ${$(c.limit)}` : `  ${Math.round((c.amount / m.spent) * 100)}%`}</Text>
                  </Text>
                </View>
                <Bar value={c.limit ? c.amount / c.limit : c.amount / m.byCategory[0].amount} color={c.limit && c.amount > c.limit ? C.danger : GOLD} height={3} />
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
        <Heading color={GOLD}>Weekly review</Heading>
        {review && (
          <View style={[st.card, { gap: 10 }]}>
            <Text style={st.body}>{review.text}</Text>
            {review.cuts.map((c, i) => (
              <Text key={i} style={st.body}>
                <Text style={{ color: GOLD, fontWeight: '700' }}>{i + 1}.  </Text>
                {c}
              </Text>
            ))}
            <Text style={st.dim}>{review.day === s.day ? 'Written today' : `Written ${review.day}`}, by Claude from your log. A read of your spending, not financial advice.</Text>
          </View>
        )}
        <Btn label={reviewing ? 'Reading your week…' : review ? 'Review again' : 'Review my week'} kind="ghost" onPress={runReview} disabled={reviewing} />
        {reviewing && <ActivityIndicator color={GOLD} />}
        {!!reviewError && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{reviewError}</Text>}
      </View>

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

      {budgetOpen && <PlanSheet s={s} act={act} onClose={() => setBudgetOpen(false)} />}
    </ScrollView>
  );
}

const sec = { gap: 10, marginTop: 6 } as const;

/** Income, savings and fixed bills in; the monthly budget out. Limits per category are optional. */
function PlanSheet({ s, act, onClose }: { s: State; act: Act; onClose: () => void }) {
  const m = s.money;
  const num = (t: string) => Number(t.replace(',', '.')) || 0;
  const [symbol, setSymbol] = useState(m.symbol);
  const [income, setIncome] = useState(m.income ? String(m.income) : '');
  const [save, setSave] = useState(m.save ? String(m.save) : '');
  const [budget, setBudgetText] = useState(m.budget ? String(m.budget) : '');
  const [fixed, setFixed] = useState(m.fixed.map((f) => ({ name: f.name, amount: f.amount, day: f.day })));
  const [bill, setBill] = useState({ name: '', amount: '', day: '' });
  const [limits, setLimits] = useState<Record<string, string>>(Object.fromEntries(Object.entries(m.limits).map(([c, v]) => [c, String(v)])));
  const sym = symbol.trim() || '$';
  const billOk = !!bill.name.trim() && num(bill.amount) > 0;

  return (
    <Sheet visible onClose={onClose} title="Money plan">
      <Label>What comes in each month, after tax</Label>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={symbol} onChangeText={setSymbol} accessibilityLabel="Currency symbol" maxLength={3} autoCapitalize="none" style={{ width: 64, textAlign: 'center' }} />
        <Field value={income} onChangeText={setIncome} placeholder="Income, e.g. 3200" keyboardType="decimal-pad" accessibilityLabel="Monthly income" style={{ flex: 1, minWidth: 0 }} />
      </View>
      <Label>What you want to put aside each month</Label>
      <Field value={save} onChangeText={setSave} placeholder="Savings, e.g. 400" keyboardType="decimal-pad" accessibilityLabel="Monthly savings" />

      <Label>Fixed bills: rent, phone, subscriptions</Label>
      {fixed.length > 0 && (
        <Group>
          {fixed.map((f, i) => (
            <View key={i} style={st.questRow}>
              <Text style={[st.body, { flex: 1 }]}>{f.name}</Text>
              <Text style={[st.dim, st.num]}>
                {sym}
                {f.amount} · day {f.day}
              </Text>
              <Pressable onPress={() => setFixed(fixed.filter((_, j) => j !== i))} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`}>
                <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
              </Pressable>
            </View>
          ))}
        </Group>
      )}
      <View style={[st.row, { gap: 8 }]}>
        <Field value={bill.name} onChangeText={(name) => setBill({ ...bill, name })} placeholder="Bill, e.g. Rent" accessibilityLabel="Fixed bill name" style={{ flex: 1, minWidth: 0 }} />
        <Field value={bill.amount} onChangeText={(amount) => setBill({ ...bill, amount })} placeholder="0" keyboardType="decimal-pad" accessibilityLabel="Fixed bill amount" style={{ width: 80, textAlign: 'center' }} />
        <Field value={bill.day} onChangeText={(day) => setBill({ ...bill, day })} placeholder="day" keyboardType="number-pad" maxLength={2} accessibilityLabel="Day of the month it is due" style={{ width: 62, textAlign: 'center' }} />
      </View>
      <Btn
        label="Add this bill"
        kind="ghost"
        disabled={!billOk}
        onPress={() => {
          setFixed([...fixed, { name: bill.name.trim(), amount: num(bill.amount), day: Math.min(31, Math.max(1, Math.round(num(bill.day)) || 1)) }]);
          setBill({ name: '', amount: '', day: '' });
        }}
      />

      {num(income) > 0 ? (
        <Text style={[st.body, st.num]}>
          Left to spend: <Text style={{ color: GOLD, fontWeight: '700' }}>{sym}{spendable(num(income), num(save), fixed)}</Text> a month. That becomes your budget, and the app splits it over the
          days left.
        </Text>
      ) : (
        <>
          <Label>No income entered: type the monthly budget yourself</Label>
          <Field value={budget} onChangeText={setBudgetText} placeholder="e.g. 900, or 0 to turn the daily allowance off" keyboardType="decimal-pad" accessibilityLabel="Monthly budget" />
        </>
      )}

      <Label>Limit per category in a month (optional)</Label>
      {SPEND_CATEGORIES.map((c) => (
        <View key={c} style={[st.row, { gap: 8 }]}>
          <Text style={[st.body, { flex: 1 }]}>{c}</Text>
          <Field value={limits[c] ?? ''} onChangeText={(v) => setLimits({ ...limits, [c]: v })} placeholder="no limit" keyboardType="decimal-pad" accessibilityLabel={`${c} limit`} style={{ width: 120, textAlign: 'center' }} />
        </View>
      ))}
      <Btn
        label="Save"
        onPress={() => {
          act((x) =>
            setMoneyPlan(setBudget(x, num(budget), symbol), {
              income: num(income),
              save: num(save),
              fixed,
              limits: Object.fromEntries(Object.entries(limits).map(([c, v]) => [c, num(v)])),
            }),
          );
          onClose();
        }}
      />
    </Sheet>
  );
}
