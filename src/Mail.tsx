import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { sortMail } from './ai';
import { EFFORT, State, dropMail, dueLabel, fmtMoney, setMail, takeMailBill, takeMailTodo } from './game';
import { Inbox, fetchMail, inboxFor } from './gmail';
import { getSecret } from './secrets';
import { Act } from './store';
import { Btn, C, buzz, st } from './ui';

/**
 * What Gmail turned up, waiting for a yes or a no. One check reads the new mail once and finds both bills and to-dos;
 * the Money tab shows the bills and the task list shows the to-dos. Nothing is logged until the user taps Add.
 */
export function MailBox({ s, act, kind }: { s: State; act: Act; kind: 'bills' | 'todos' }) {
  // The Money tab reads the money inbox and the task list reads the main one. With one account connected, both read that one.
  const [box, setBox] = useState<Inbox | null>(null);
  const on = !!box;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    inboxFor(kind).then(setBox);
  }, [kind]);

  const check = async () => {
    if (!box) return;
    setBusy(true);
    setNote('');
    try {
      const emails = await fetchMail(s.mail.seen, box);
      if (!emails.length) return setNote(`No new email in your ${box} inbox since the last check.`);
      const found = await sortMail(emails, s.day, await getSecret('claude_key'));
      act((x) => setMail(x, emails.map((e) => e.id), found.bills, found.todos));
      const other = kind === 'bills' ? found.todos.length : found.bills.length;
      setNote(
        `Read ${emails.length} ${emails.length === 1 ? 'email' : 'emails'} from your ${box} inbox: ${found.bills.length} ${found.bills.length === 1 ? 'bill' : 'bills'}, ${found.todos.length} ${found.todos.length === 1 ? 'to-do' : 'to-dos'}.` +
          (other ? ` The ${kind === 'bills' ? 'to-dos are on the Today tab under Tasks' : 'bills are on the Money tab'}.` : ''),
      );
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not check Gmail. Try again.');
      setBox(await inboxFor(kind)); // an expired sign-in disconnects itself
    } finally {
      setBusy(false);
    }
  };

  const rows = kind === 'bills' ? s.mail.bills : s.mail.todos;
  if (!on && !rows.length) return kind === 'bills' ? <Text style={[st.dim, { paddingHorizontal: 4 }]}>Connect Gmail on the Quests tab to pull bills in from your email.</Text> : null;

  return (
    <View style={{ padding: 12, gap: 10, borderTopWidth: 1, borderTopColor: C.line }}>
      {s.mail.bills.map(
        (b) =>
          kind === 'bills' && (
            <Row key={b.id} title={`${fmtMoney(s, b.total)} · ${b.note || b.category}`} sub={`${b.day === s.day ? 'Today' : b.day} · ${b.category} · from your email`} onAdd={() => (buzz(true), act((x) => takeMailBill(x, b.id)))} onDrop={() => act((x) => dropMail(x, b.id))} />
          ),
      )}
      {s.mail.todos.map(
        (t) =>
          kind === 'todos' && (
            <Row key={t.id} title={t.title} sub={[`${EFFORT[t.difficulty]} task`, t.due ? dueLabel(s, { ...t, createdOn: s.day }) : '', 'from your email'].filter(Boolean).join(' · ')} onAdd={() => (buzz(), act((x) => takeMailTodo(x, t.id)))} onDrop={() => act((x) => dropMail(x, t.id))} />
          ),
      )}
      {on && <Btn label={busy ? 'Reading your email…' : kind === 'bills' ? 'Check Gmail for bills' : 'Check Gmail for to-dos'} kind="ghost" onPress={check} disabled={busy} />}
      {busy && <ActivityIndicator color={C.accent} />}
      {!!note && <Text style={st.dim}>{note}</Text>}
    </View>
  );
}

function Row({ title, sub, onAdd, onDrop }: { title: string; sub: string; onAdd: () => void; onDrop: () => void }) {
  return (
    <View style={[st.row, { gap: 10 }]}>
      <View style={{ flex: 1 }}>
        <Text style={st.body}>{title}</Text>
        <Text style={st.dim}>{sub}</Text>
      </View>
      <Pressable onPress={onAdd} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Add ${title}`}>
        <Text style={{ color: C.accent, fontWeight: '700', fontSize: 14 }}>Add</Text>
      </Pressable>
      <Pressable onPress={onDrop} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Dismiss ${title}`}>
        <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
      </Pressable>
    </View>
  );
}
