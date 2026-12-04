import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import {
  ALL_DAYS,
  Area,
  BREAK_XP,
  HITS_TO_GROW,
  PASS,
  Quest,
  State,
  addPrivilege,
  daysLabel,
  deleteArea,
  deletePrivilege,
  deleteQuest,
  fmtTime,
  initial,
  movePrivilegeUp,
  slug,
  saveArea,
  saveQuest,
} from './game';
import { askForReminders } from './notify';
import { GOOGLE_REDIRECT, disconnectGmail, gmailConnected, startGmailLogin } from './gmail';
import { getSecret, setSecret } from './secrets';
import { StudyPlan } from './Study';
import { WHOOP_REDIRECT, disconnectWhoop, startWhoopLogin, whoopConnected } from './whoop';
import { Act } from './store';
import { SystemBox } from './System';
import { AREA_COLORS, Btn, C, Chip, Dot, Field, Group, Label, Sheet, st } from './ui';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

type QuestDraft = Partial<Quest> & { areaId: string };

export function Manage({ s, act, syncWhoop }: { s: State; act: Act; syncWhoop: () => Promise<string> }) {
  const [quest, setQuest] = useState<QuestDraft | null>(null);
  const [area, setArea] = useState<Partial<Area> | null>(null);
  const [privilege, setPrivilege] = useState('');
  const [guide, setGuide] = useState(false);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  const setSetting = (patch: Partial<State['settings']>) => act((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const submitPrivilege = () => {
    if (!privilege.trim()) return;
    act((x) => addPrivilege(x, privilege));
    setPrivilege('');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <SystemBox s={s} act={act} />

      <Text style={[st.h1, { marginTop: 12 }]}>Quests</Text>
      <Text style={[st.dim, { marginBottom: 4 }]}>Tap a quest to change it. This list is what shows up on Today.</Text>

      {s.areas.map((a) => (
        <View key={a.id} style={{ gap: 8, marginTop: 8 }}>
          <Pressable
            onPress={() => setArea(a)}
            accessibilityRole="button"
            accessibilityLabel={`Edit area ${a.name}`}
            style={[st.row, { justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 32 }]}
          >
            <View style={[st.row, { gap: 8 }]}>
              <Dot color={a.color} />
              <Text style={st.h2}>{a.name}</Text>
              <Text style={st.dim}>{a.stat}</Text>
            </View>
            <Label color={C.accent}>Edit</Label>
          </Pressable>
          <Group>
            {s.quests
              .filter((q) => q.areaId === a.id && !q.penaltyDay)
              .map((q) => (
                <Pressable
                  key={q.id}
                  onPress={() => setQuest(q)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit quest ${q.title}`}
                  style={({ pressed }) => [st.questRow, pressed && { backgroundColor: C.raised }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={st.body}>{q.title}</Text>
                    <Text style={st.dim}>
                      {q.target > 1 || q.adaptive ? `${q.target} ${q.unit} · ` : ''}
                      {daysLabel(q.days)}
                      {q.adaptive ? ' · adapts' : ''}
                      {q.optional ? ' · bonus' : ''}
                    </Text>
                  </View>
                  <Text style={[st.num, { color: C.accent, fontWeight: '700' }]}>+{q.xp}</Text>
                  <Text style={{ color: C.dim, fontSize: 20 }}>›</Text>
                </Pressable>
              ))}
            <Pressable
              onPress={() => setQuest({ areaId: a.id })}
              accessibilityRole="button"
              accessibilityLabel={`Add quest to ${a.name}`}
              style={({ pressed }) => [st.questRow, { minHeight: 48 }, pressed && { backgroundColor: C.raised }]}
            >
              <Text style={{ color: a.color, fontSize: 16, fontWeight: '700' }}>+ Add quest</Text>
            </Pressable>
          </Group>
        </View>
      ))}
      <Btn label="+ New area" kind="ghost" onPress={() => setArea({ color: AREA_COLORS[s.areas.length % AREA_COLORS.length] })} style={{ marginTop: 8 }} />

      <Text style={[st.h1, head]}>Study plan</Text>
      <StudyPlan s={s} act={act} />

      <Text style={[st.h1, head]}>Privileges</Text>
      <Text style={st.dim}>
        What you lose when you miss a day. A day is missed when fewer than {Math.round(PASS * 100)}% of its required quests are done, so one slip does not
        cost you. One missed day locks the top one for the next day. Each further miss in a row locks one more. One kept day unlocks all. Using a
        locked one costs {BREAK_XP} XP.
      </Text>
      <Group style={{ marginTop: 4 }}>
        {s.privileges.map((p, i) => (
          <View key={p.id} style={st.questRow}>
            <Text style={[st.num, { color: s.locked.includes(p.id) ? C.danger : C.dim, fontWeight: '800', width: 18 }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={st.body}>{p.title}</Text>
              {s.locked.includes(p.id) && <Text style={{ color: C.danger, fontSize: 13, fontWeight: '600' }}>Locked today</Text>}
            </View>
            {i > 0 && (
              <Pressable onPress={() => act((x) => movePrivilegeUp(x, p.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Move ${p.title} up`}>
                <Text style={{ color: C.text, fontSize: 18, paddingHorizontal: 8 }}>↑</Text>
              </Pressable>
            )}
            <Pressable onPress={() => act((x) => deletePrivilege(x, p.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${p.title}`}>
              <Text style={{ color: C.dim, fontSize: 22, paddingLeft: 4 }}>×</Text>
            </Pressable>
          </View>
        ))}
        <View style={[st.row, { gap: 8, padding: 12 }]}>
          <TextInput
            value={privilege}
            onChangeText={setPrivilege}
            placeholder="Add a privilege, e.g. Gaming"
            placeholderTextColor={C.dim}
            selectionColor={C.accent}
            returnKeyType="done"
            onSubmitEditing={submitPrivilege}
            accessibilityLabel="New privilege"
            style={[st.field, { flex: 1, borderWidth: 0, backgroundColor: C.raised }]}
          />
          <Btn label="Add" onPress={submitPrivilege} disabled={!privilege.trim()} style={{ minHeight: 46, paddingHorizontal: 16 }} />
        </View>
      </Group>

      <Btn label="Lock apps on this phone" kind="ghost" onPress={() => setGuide(true)} style={{ marginTop: 8 }} />
      <Sheet visible={guide} onClose={() => setGuide(false)} title="Phone lock">
        <Text style={st.dim}>iPhone sends you back here when you open an app whose privilege is locked. Each try costs XP. Set it up once per app in the Shortcuts app.</Text>
        {[
          'Add the app as a privilege, named like the app, e.g. Instagram.',
          'Shortcuts > Automation > + > App. Pick the app, tick Is Opened, choose Run Immediately.',
          'Add action Format Date: Current Date, format Custom, yyyy-MM-dd.',
          'Add action Get File from Folder: On My iPhone > LvlUp, path locks.txt.',
          'Add action Get Text from Input.',
          'Add action If: Text, does not contain, then the Formatted Date variable followed by the code below.',
          'Inside the If, add Open URLs with the link below.',
        ].map((line, i) => (
          <Text key={i} style={st.body}>
            <Text style={{ color: C.accent, fontWeight: '800' }}>{i + 1}.  </Text>
            {line}
          </Text>
        ))}
        <Label>Codes and links</Label>
        {s.privileges.map((p) => (
          <View key={p.id} style={{ gap: 2 }}>
            <Text style={[st.body, { fontWeight: '700' }]}>{p.title}</Text>
            <Text selectable style={st.dim}>
              Code  :{slug(p.title)}
            </Text>
            <Text selectable style={st.dim}>
              Link  levelup://gate?app={slug(p.title)}
            </Text>
          </View>
        ))}
        <Text style={st.dim}>Open LvlUp once after installing so the LvlUp folder appears in the Files app.</Text>
      </Sheet>

      <Connections syncWhoop={syncWhoop} />

      <Text style={[st.h1, head]}>Sleep schedule</Text>
      <Text style={st.dim}>
        With WHOOP connected, “In bed on time” and “Up on time” are judged against these from your real sleep and wake times. Without WHOOP you tick them
        yourself.
      </Text>
      <Group style={{ marginTop: 4 }}>
        <Stepper label="In bed by" value={s.settings.bedBy} step={15} wrap={1440} fmt={fmtTime} onChange={(bedBy) => setSetting({ bedBy })} />
        <Stepper label="Up by" value={s.settings.wakeBy} step={15} wrap={1440} fmt={fmtTime} onChange={(wakeBy) => setSetting({ wakeBy })} />
      </Group>

      <Text style={[st.h1, head]}>Reminders</Text>
      <Group>
        <View style={[st.questRow, { justifyContent: 'space-between' }]}>
          <Text style={st.body}>Keep me on track</Text>
          <Switch
            value={s.settings.reminders}
            accessibilityLabel="Reminders"
            trackColor={{ true: C.accent, false: C.line }}
            onValueChange={async (on) => setSetting({ askedReminders: true, reminders: on ? await askForReminders() : false })}
          />
        </View>
        <Stepper label="Morning start" value={s.settings.morningHour} min={4} max={12} onChange={(morningHour) => setSetting({ morningHour })} />
        <Stepper label="Evening warning" value={s.settings.eveningHour} min={13} max={23} onChange={(eveningHour) => setSetting({ eveningHour })} />
      </Group>
      {!s.settings.reminders && s.settings.askedReminders && (
        <Text style={[st.dim, { paddingHorizontal: 4 }]}>If the switch will not stay on, allow notifications for LvlUp in the iPhone Settings app.</Text>
      )}

      <Text style={[st.h1, head]}>Danger zone</Text>
      <Btn
        label={armed ? 'Tap again to erase everything' : 'Reset all progress'}
        kind="danger"
        onPress={() => (armed ? (act((x) => initial(x.day)), setArmed(false)) : setArmed(true))}
      />

      {quest && <QuestSheet s={s} act={act} draft={quest} onClose={() => setQuest(null)} />}
      {area && <AreaSheet s={s} act={act} draft={area} onClose={() => setArea(null)} />}
    </ScrollView>
  );
}

/** Keys for the two outside services. Values go to the iPhone Keychain and are never shown again. */
function Connections({ syncWhoop }: { syncWhoop: () => Promise<string> }) {
  const [claudeSaved, setClaudeSaved] = useState(false);
  const [claude, setClaude] = useState('');
  const [whoopKeys, setWhoopKeys] = useState(false);
  const [whoopOn, setWhoopOn] = useState(false);
  const [gmailId, setGmailId] = useState(false);
  const [gmail, setGmail] = useState({ main: false, money: false });
  const [googleId, setGoogleId] = useState('');
  const [id, setId] = useState('');
  const [secret, setSecretText] = useState('');
  const [note, setNote] = useState('');

  const refresh = async () => {
    setClaudeSaved(!!(await getSecret('claude_key')));
    setWhoopKeys(!!(await getSecret('whoop_id')) && !!(await getSecret('whoop_secret')));
    setWhoopOn(await whoopConnected());
    setGmailId(!!(await getSecret('google_id')));
    setGmail({ main: await gmailConnected('main'), money: await gmailConnected('money') });
  };
  useEffect(() => {
    refresh();
  }, []);

  const run = async (fn: () => Promise<string | void>) => {
    try {
      setNote((await fn()) || '');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'That did not work. Try again.');
    }
    refresh();
  };

  return (
    <>
      <Text style={[st.h1, head]}>Connections</Text>
      <Text style={st.dim}>Keys are stored in this phone's Keychain. They are not in your save data and never leave the phone except to that service.</Text>

      <Group style={{ marginTop: 4 }}>
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={[st.body, { fontWeight: '700' }]}>Claude API key {claudeSaved ? '· saved' : ''}</Text>
          <Text style={st.dim}>For AI calorie estimates on the Food tab. Create a key at console.anthropic.com. Each estimate costs about a cent.</Text>
          {claudeSaved ? (
            <Btn label="Remove key" kind="ghost" onPress={() => run(() => setSecret('claude_key', ''))} />
          ) : (
            <View style={[st.row, { gap: 8 }]}>
              <Field value={claude} onChangeText={setClaude} placeholder="sk-ant-..." secureTextEntry autoCapitalize="none" autoCorrect={false} accessibilityLabel="Claude API key" style={{ flex: 1 }} />
              <Btn label="Save" disabled={!claude.trim()} onPress={() => run(async () => (await setSecret('claude_key', claude), setClaude('')))} />
            </View>
          )}
        </View>

        <View style={{ padding: 14, gap: 10 }}>
          <Text style={[st.body, { fontWeight: '700' }]}>WHOOP {whoopOn ? '· connected' : ''}</Text>
          {whoopOn ? (
            <>
              <Text style={st.dim}>Sleep and recovery sync when you open the app. The Sleep quest completes itself.</Text>
              <View style={[st.row, { gap: 8 }]}>
                <Btn label="Sync now" style={{ flex: 1 }} onPress={() => run(syncWhoop)} />
                <Btn label="Disconnect" kind="ghost" onPress={() => run(disconnectWhoop)} />
              </View>
            </>
          ) : (
            <>
              <Text style={st.dim}>
                One-time setup: at developer-dashboard.whoop.com create an app with scopes read:sleep, read:recovery and offline, and redirect URL{' '}
                <Text style={{ color: C.text, fontWeight: '700' }}>{WHOOP_REDIRECT}</Text>. Paste its Client ID and Client Secret here.
              </Text>
              {!whoopKeys && (
                <>
                  <Field value={id} onChangeText={setId} placeholder="Client ID" autoCapitalize="none" autoCorrect={false} accessibilityLabel="WHOOP client ID" />
                  <Field value={secret} onChangeText={setSecretText} placeholder="Client Secret" secureTextEntry autoCapitalize="none" autoCorrect={false} accessibilityLabel="WHOOP client secret" />
                </>
              )}
              <View style={[st.row, { gap: 8 }]}>
                <Btn
                  label="Connect WHOOP"
                  style={{ flex: 1 }}
                  disabled={!whoopKeys && !(id.trim() && secret.trim())}
                  onPress={() =>
                    run(async () => {
                      if (!whoopKeys) {
                        await setSecret('whoop_id', id);
                        await setSecret('whoop_secret', secret);
                        setId('');
                        setSecretText('');
                      }
                      await startWhoopLogin();
                    })
                  }
                />
                {whoopKeys && <Btn label="Forget keys" kind="ghost" onPress={() => run(async () => (await setSecret('whoop_id', ''), await setSecret('whoop_secret', '')))} />}
              </View>
            </>
          )}
        </View>

        <View style={{ padding: 14, gap: 10 }}>
          <Text style={[st.body, { fontWeight: '700' }]}>
            Gmail {gmail.main && gmail.money ? '· both inboxes connected' : gmail.main ? '· main inbox connected' : gmail.money ? '· money inbox connected' : ''}
          </Text>
          {gmailId ? (
            <Text style={st.dim}>
              Read-only. Connect one inbox or both, and pick the matching account on Google's page. The Money tab reads the money inbox for bills and the task
              list reads the main inbox for to-dos. With one connected, both read that one. The text of those emails goes to Claude with your key. Nothing is
              added until you tap Add. Google signs a test app out after 7 days: connect again when it stops.
            </Text>
          ) : (
            <>
              <Text style={st.dim}>
                One-time setup at console.cloud.google.com: make a project, turn on the Gmail API, set the consent screen to Testing with each of your Gmail
                addresses as a test user, then create an OAuth client of type iOS with bundle ID{' '}
                <Text style={{ color: C.text, fontWeight: '700' }}>{GOOGLE_REDIRECT.split(':')[0]}</Text>. Paste its Client ID here. One ID covers both
                inboxes. There is no secret to paste.
              </Text>
              <Field value={googleId} onChangeText={setGoogleId} placeholder="Client ID (ends in .apps.googleusercontent.com)" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Google client ID" />
            </>
          )}
          {(['main', 'money'] as const).map((box) => (
            <View key={box} style={[st.row, { gap: 8 }]}>
              <Text style={[st.body, { flex: 1 }]}>
                {box === 'main' ? 'Main inbox: to-dos' : 'Money inbox: bills'}
                {gmail[box] ? ' · connected' : ''}
              </Text>
              {gmail[box] ? (
                <Btn label={`Disconnect ${box}`} kind="ghost" onPress={() => run(() => disconnectGmail(box))} />
              ) : (
                <Btn
                  label={`Connect ${box}`}
                  disabled={!gmailId && !googleId.trim()}
                  onPress={() =>
                    run(async () => {
                      if (!gmailId) {
                        await setSecret('google_id', googleId);
                        setGoogleId('');
                      }
                      await startGmailLogin(box);
                    })
                  }
                />
              )}
            </View>
          ))}
          {gmailId && !gmail.main && !gmail.money && <Btn label="Forget ID" kind="ghost" onPress={() => run(() => setSecret('google_id', ''))} />}
        </View>
      </Group>
      {!!note && <Text style={[st.body, { fontSize: 14, paddingHorizontal: 4 }]}>{note}</Text>}
    </>
  );
}

/** A − value + row. Either clamped to min..max, or wrapping round (`wrap`: 1440 for a time of day). */
function Stepper({
  label,
  value,
  min = 0,
  max = 0,
  step = 1,
  wrap,
  fmt = hourLabel,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  wrap?: number;
  fmt?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const move = (d: number) => onChange(wrap ? (value + d * step + wrap) % wrap : Math.max(min, Math.min(max, value + d * step)));
  return (
    <View style={[st.questRow, { justifyContent: 'space-between' }]}>
      <Text style={st.body}>{label}</Text>
      <View style={[st.row, { gap: 6 }]}>
        <Chip label="−" on={false} onPress={() => move(-1)} />
        <Text style={[st.body, st.num, { width: 84, textAlign: 'center', fontWeight: '700' }]}>{fmt(value)}</Text>
        <Chip label="+" on={false} onPress={() => move(1)} />
      </View>
    </View>
  );
}

function QuestSheet({ s, act, draft, onClose }: { s: State; act: Act; draft: QuestDraft; onClose: () => void }) {
  const [title, setTitle] = useState(draft.title ?? '');
  const [areaId, setAreaId] = useState(draft.areaId);
  const [target, setTarget] = useState(String(draft.target ?? 1));
  const [unit, setUnit] = useState(draft.unit ?? '');
  const [xp, setXp] = useState(draft.xp ?? 15);
  const [days, setDays] = useState(draft.days ?? ALL_DAYS);
  const [adaptive, setAdaptive] = useState(draft.adaptive ?? false);
  const [tally, setTally] = useState(draft.tally ?? false);
  const [optional, setOptional] = useState(draft.optional ?? false);
  const n = Math.max(1, Math.round(Number(target) || 1));
  const auto = !!draft.auto;

  return (
    <Sheet visible onClose={onClose} title={draft.id ? 'Edit quest' : 'New quest'}>
      <Field value={title} onChangeText={setTitle} placeholder="Quest name" accessibilityLabel="Quest name" autoFocus={!draft.id} />

      <Label>Area</Label>
      <View style={st.wrap}>
        {s.areas.map((a) => (
          <Chip key={a.id} label={a.name} on={a.id === areaId} color={a.color} onPress={() => !auto && setAreaId(a.id)} />
        ))}
      </View>

      <Label>How much (1 = a simple check-off)</Label>
      <View style={[st.row, { gap: 8 }]}>
        <Field value={target} onChangeText={setTarget} keyboardType="number-pad" accessibilityLabel="Target amount" style={{ width: 90 }} />
        <Field value={unit} onChangeText={setUnit} placeholder="unit, e.g. reps, min, pages" accessibilityLabel="Unit" style={{ flex: 1 }} autoCapitalize="none" />
      </View>

      <Label>XP reward</Label>
      <View style={st.wrap}>
        {[5, 10, 15, 25, 40].map((v) => (
          <Chip key={v} label={`+${v}`} on={xp === v} onPress={() => setXp(v)} />
        ))}
      </View>

      <Label>Days</Label>
      <View style={[st.row, { gap: 6 }]}>
        {DAY_LETTERS.map((d, i) => (
          <Pressable
            key={i}
            onPress={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
            accessibilityRole="button"
            accessibilityLabel={DAY_NAMES[i]}
            accessibilityState={{ selected: days.includes(i) }}
            style={[
              { flex: 1, height: 42, borderRadius: 2, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
              days.includes(i) && { backgroundColor: C.accent, borderColor: C.accent },
            ]}
          >
            <Text style={{ color: days.includes(i) ? C.bg : C.text, fontWeight: '700' }}>{d}</Text>
          </Pressable>
        ))}
      </View>

      {n > 1 && !auto && (
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.body}>Count one at a time</Text>
            <Text style={st.dim}>On: each tap adds 1, like glasses of water. Off: one tap completes it.</Text>
          </View>
          <Switch value={tally} onValueChange={setTally} accessibilityLabel="Count one at a time" trackColor={{ true: C.accent, false: C.line }} />
        </View>
      )}

      {n > 1 && (
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.body}>Adapt to me</Text>
            <Text style={st.dim}>{HITS_TO_GROW} hits raise the amount a step. Beat it by 20% and it rises the next day. Two misses in a row lower it.</Text>
          </View>
          <Switch value={adaptive} onValueChange={setAdaptive} accessibilityLabel="Adapt to me" trackColor={{ true: C.accent, false: C.line }} />
        </View>
      )}

      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <View style={{ flex: 1 }}>
          <Text style={st.body}>Bonus quest</Text>
          <Text style={st.dim}>Pays XP, but missing it does not break your streak or lock privileges.</Text>
        </View>
        <Switch value={optional} onValueChange={setOptional} accessibilityLabel="Bonus quest" trackColor={{ true: C.accent, false: C.line }} />
      </View>

      <Btn
        label="Save"
        disabled={!title.trim() || days.length === 0}
        onPress={() => {
          act((x) => saveQuest(x, { ...draft, title, areaId, target: n, unit: unit.trim(), xp, days, adaptive, tally, optional }));
          onClose();
        }}
      />
      {draft.id && !auto && (
        <Btn
          label="Delete quest"
          kind="danger"
          onPress={() => {
            act((x) => deleteQuest(x, draft.id!));
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function AreaSheet({ s, act, draft, onClose }: { s: State; act: Act; draft: Partial<Area>; onClose: () => void }) {
  const [name, setName] = useState(draft.name ?? '');
  const [stat, setStat] = useState(draft.stat ?? '');
  const [color, setColor] = useState(draft.color ?? AREA_COLORS[0]);
  const [armed, setArmed] = useState(false);
  const canDelete = !!draft.id && draft.id !== 'tasks' && s.areas.length > 1;

  return (
    <Sheet visible onClose={onClose} title={draft.id ? 'Edit area' : 'New area'}>
      <Field value={name} onChangeText={setName} placeholder="Area, e.g. Study, Money, Sleep" accessibilityLabel="Area name" autoFocus={!draft.id} />
      <Field value={stat} onChangeText={setStat} placeholder="Stat it builds, e.g. Intellect" accessibilityLabel="Stat name" />
      <Label>Colour</Label>
      <View style={st.wrap}>
        {AREA_COLORS.map((c) => (
          <Pressable
            key={c}
            onPress={() => setColor(c)}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${c}`}
            accessibilityState={{ selected: c === color }}
            style={{ width: 40, height: 40, backgroundColor: c, borderWidth: 3, borderColor: c === color ? C.text : 'transparent' }}
          />
        ))}
      </View>
      <Btn
        label="Save"
        disabled={!name.trim()}
        onPress={() => {
          act((x) => saveArea(x, { id: draft.id, name: name.trim(), stat: stat.trim() || name.trim(), color }));
          onClose();
        }}
      />
      {canDelete && (
        <Btn
          label={armed ? 'Tap again: deletes the area and its quests' : 'Delete area'}
          kind="danger"
          onPress={() => (armed ? (act((x) => deleteArea(x, draft.id!)), onClose()) : setArmed(true))}
        />
      )}
    </Sheet>
  );
}

const head = { marginTop: 22 } as const;
