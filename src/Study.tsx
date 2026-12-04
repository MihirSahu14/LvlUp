import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { planStudy } from './ai';
import { State, setStudy } from './game';
import { getSecret } from './secrets';
import { Act } from './store';
import { Btn, C, Check, Field, Group, buzz, st } from './ui';

const MIND = '#A9AD62';

/** Quests tab: says what you are learning, and Claude turns it into named sessions. The study quest on Today shows the next one. */
export function StudyPlan({ s, act }: { s: State; act: Act }) {
  const plan = s.study;
  const [goal, setGoal] = useState(plan?.goal ?? '');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const same = !!plan && goal.trim().toLowerCase() === plan.goal.toLowerCase();
  const minutes = s.quests.find((q) => q.id === plan?.questId)?.target ?? 30;

  const make = async () => {
    setBusy(true);
    setError('');
    try {
      // Same goal: carry on after what is done. A new goal starts from scratch.
      const covered = same ? plan.sessions.slice(0, plan.at) : [];
      const sessions = await planStudy(goal, notes, minutes, covered, await getSecret('claude_key'));
      buzz(true);
      act((x) => setStudy(x, goal, sessions));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Text style={st.dim}>
        Say what you are learning. Claude writes 14 sessions, and the study quest on the Today tab names the next one instead of “study 30 min”. Finish the quest
        and the plan moves on at midnight.
      </Text>
      <Field value={goal} onChangeText={setGoal} placeholder="What are you learning? e.g. system design interviews" accessibilityLabel="What you are learning" />
      <Field value={notes} onChangeText={setNotes} placeholder="Your level, a book or course, a deadline (optional)" accessibilityLabel="Notes for the plan" />
      <Btn label={busy ? 'Planning…' : !plan ? 'Plan my sessions' : same ? 'Plan the next 14' : 'Start a new plan'} onPress={make} disabled={busy || !goal.trim()} />
      {busy && <ActivityIndicator color={MIND} />}
      {!!error && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
      {plan && (
        <Group>
          {plan.sessions.map((t, i) => (
            <View key={i} style={st.questRow}>
              <Check done={i < plan.at} color={MIND} />
              <Text style={[st.body, { flex: 1 }, i < plan.at && { color: C.dim }, i === plan.at && { fontWeight: '700' }]}>{t}</Text>
              {i === plan.at && <Text style={[st.dim, { color: MIND, fontWeight: '700' }]}>next</Text>}
            </View>
          ))}
        </Group>
      )}
    </View>
  );
}
