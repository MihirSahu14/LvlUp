import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { Command, State, runCommands } from './game';
import { Turn, askSystem } from './ai';
import { getSecret } from './secrets';
import { Act } from './store';
import { Btn, C, Chip, Dot, Frame, Label, buzz, st } from './ui';

const STARTERS = [
  ['Muscle plan', 'Build me a bodyweight plan to gain muscle, no equipment. Spread push, legs and core over the week with a rest day, and replace my current training quests.'],
  ['Easier mornings', 'My mornings are too packed. Make them easier without dropping what matters.'],
  ['Harsher stakes', 'Make the punishments hit harder. Add privileges I would really miss.'],
];

/** Say what you want changed. The AI proposes changes, and nothing happens until Apply is tapped. */
export function SystemBox({ s, act }: { s: State; act: Act }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]); // ponytail: this visit only; persist it if the conversation should survive a tab switch
  const [pending, setPending] = useState<Command[]>([]);
  const last = turns.at(-1);
  const labels = runCommands(s, pending).labels;

  const send = async () => {
    const you = text.trim();
    setBusy(true);
    setError('');
    try {
      const out = await askSystem(you, s, turns, await getSecret('claude_key'));
      setTurns([...turns, { you, system: out.reply }]);
      setPending(out.commands);
      setText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const settle = (apply: boolean) => {
    if (apply) {
      buzz(true);
      act((x) => runCommands(x, pending).s);
    }
    const outcome = apply ? `Applied ${labels.length} ${labels.length === 1 ? 'change' : 'changes'}.` : 'Discarded. Nothing changed.';
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, outcome } : x)));
    setPending([]);
  };

  return (
    <Frame style={{ gap: 12 }}>
      <View style={[st.row, { gap: 10 }]}>
        <Dot color={C.accent} />
        <Label color={C.accent} style={{ fontSize: 12, letterSpacing: 3 }}>
          The System
        </Label>
      </View>
      <Text style={st.dim}>Say what you want changed: quests, tasks, milestones, punishments, spending, groceries. Nothing changes until you approve it.</Text>

      {last && (
        <View style={{ gap: 6, borderLeftWidth: 1.5, borderLeftColor: C.rule, paddingLeft: 12 }}>
          <Text style={st.dim}>You: {last.you}</Text>
          <Text style={[st.body, { fontSize: 15, lineHeight: 21 }]}>{last.system}</Text>
          {!!last.outcome && <Text style={{ color: C.accent, fontSize: 13, fontWeight: '700' }}>{last.outcome}</Text>}
        </View>
      )}

      {labels.length > 0 && (
        <View style={{ gap: 10 }}>
          <Label>Proposed changes</Label>
          {labels.map((l, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ marginTop: 7 }}>
                <Dot color={C.accent} />
              </View>
              <Text style={[st.body, { flex: 1, fontSize: 15, lineHeight: 21 }]}>{l}</Text>
            </View>
          ))}
          <View style={[st.row, { gap: 8 }]}>
            <Btn label={`Apply ${labels.length}`} onPress={() => settle(true)} style={{ flex: 1 }} />
            <Btn label="Discard" kind="ghost" onPress={() => settle(false)} />
          </View>
        </View>
      )}

      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Type, or tap the mic on your keyboard and say it"
        placeholderTextColor={C.dim}
        selectionColor={C.accent}
        multiline
        accessibilityLabel="Tell the System what to change"
        style={[st.field, { borderWidth: 0, backgroundColor: C.raised, minHeight: 76, paddingTop: 12, textAlignVertical: 'top' }]}
      />
      {!last && !text && (
        <View style={st.wrap}>
          {STARTERS.map(([label, full]) => (
            <Chip key={label} label={label} on={false} onPress={() => setText(full)} />
          ))}
        </View>
      )}
      <Btn label={busy ? 'Thinking…' : 'Send'} onPress={send} disabled={busy || !text.trim()} />
      {busy && <ActivityIndicator color={C.accent} />}
      {!!error && <Text style={{ color: C.danger, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
    </Frame>
  );
}
