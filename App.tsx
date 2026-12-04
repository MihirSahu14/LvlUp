import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Cinzel_700Bold, Cinzel_900Black, useFonts } from '@expo-google-fonts/cinzel';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Food } from './src/Food';
import { GATE_MAX, GATE_XP, State, dayKey, gateAttempt, gateFile, gateTarget, slug } from './src/game';
import { writeGateFile } from './src/gatefile';
import { Manage } from './src/Manage';
import { Money } from './src/Money';
import { Status } from './src/Status';
import { Today } from './src/Today';
import { LevelUp, useGame } from './src/store';
import { Btn, C, F, Label, RankBadge, st } from './src/ui';
import { finishGmailLogin, isGmailRedirect } from './src/gmail';
import { finishWhoopLogin, isWhoopRedirect } from './src/whoop';

const TABS = ['Today', 'Food', 'Money', 'Status', 'Quests'] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  // If the typeface fails to load the app still opens, in the system font.
  const [fontsReady, fontError] = useFonts({ Cinzel_700Bold, Cinzel_900Black });
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const insets = useSafeAreaInsets();
  const { state, act, problem, levelUp, clearLevelUp, syncWhoop, gain } = useGame();
  const [tab, setTab] = useState<Tab>('Today');
  const [notice, setNotice] = useState('');
  const [gateHit, setGateHit] = useState<{ app: string; key: number } | null>(null);

  // WHOOP sends the user back to levelup://whoop?code=... after they approve access.
  useEffect(() => {
    const handle = (url?: string | null) => {
      // A Shortcuts automation opens levelup://gate?app=instagram when a gated app is opened.
      const gate = url && /\/gate\?(?:.*&)?app=([^&#]+)/.exec(url);
      if (gate) return setGateHit({ app: decodeURIComponent(gate[1]), key: Date.now() });
      // Google sends the user back to com.levelup.quest:/oauthredirect?code=... after they allow Gmail.
      if (url && isGmailRedirect(url)) {
        finishGmailLogin(url)
          .then((box) => setNotice(box === 'money' ? 'Money Gmail connected. Check it from the Money tab.' : 'Main Gmail connected. Check it from the task list.'))
          .catch((e) => setNotice(e instanceof Error ? e.message : 'Gmail sign-in failed.'));
        return;
      }
      if (!url || !isWhoopRedirect(url)) return;
      finishWhoopLogin(url)
        .then(syncWhoop)
        .then((msg) => setNotice(`WHOOP connected. ${msg}`))
        .catch((e) => setNotice(e instanceof Error ? e.message : 'WHOOP sign-in failed.'));
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, [syncWhoop]);

  // Count the attempt once the save is loaded (the link can arrive before it).
  const ready = !!state;
  useEffect(() => {
    if (gateHit && ready) act((x) => gateAttempt(x, gateHit.app));
  }, [gateHit, ready, act]);

  // Keep the file the automation reads in step with today's locks.
  const lockFile = state ? gateFile(state) : null;
  useEffect(() => {
    if (lockFile !== null) writeGateFile(lockFile);
  }, [lockFile]);

  if (!state) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        {problem === 'load' ? (
          <Text style={[st.body, { textAlign: 'center' }]}>
            Could not read your saved progress. Nothing was changed. Close the app fully and open it again.
          </Text>
        ) : (
          <ActivityIndicator color={C.accent} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {problem === 'save' && (
        <Text style={{ backgroundColor: C.danger, color: C.bg, padding: 8, textAlign: 'center', fontWeight: '700' }}>
          Could not save. Free up storage on the phone, then tick something again.
        </Text>
      )}
      {!!notice && (
        <Pressable onPress={() => setNotice('')} accessibilityRole="button" accessibilityLabel="Dismiss message">
          <Text style={{ backgroundColor: C.accentSoft, color: C.text, padding: 10, textAlign: 'center', fontWeight: '600' }}>{notice}  ·  tap to hide</Text>
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        {tab === 'Today' && <Today s={state} act={act} />}
        {tab === 'Food' && <Food s={state} act={act} />}
        {tab === 'Money' && <Money s={state} act={act} />}
        {tab === 'Status' && <Status s={state} act={act} />}
        {tab === 'Quests' && <Manage s={state} act={act} syncWhoop={syncWhoop} />}
      </View>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: C.rule,
          backgroundColor: C.bg,
          paddingBottom: insets.bottom,
        }}
      >
        {TABS.map((t) => {
          const on = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              accessibilityRole="tab"
              accessibilityLabel={t}
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <TabIcon tab={t} color={on ? C.accent : C.dim} />
              <Text style={{ fontFamily: F.display, color: on ? C.accent : C.dim, fontSize: 9.5, letterSpacing: 1.2 }}>{t.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>
      {gain && !levelUp && <XpFloat key={gain.key} amount={gain.amount} bottom={insets.bottom + 84} />}
      {levelUp && <LevelUpOverlay info={levelUp} onClose={clearLevelUp} />}
      {gateHit && <Gate key={gateHit.key} s={state} app={gateHit.app} onClose={() => (setGateHit(null), setTab('Today'))} />}
    </View>
  );
}

// Three tiny icons drawn with plain views: no icon font to ship or load.
function TabIcon({ tab, color }: { tab: Tab; color: string }) {
  if (tab === 'Today')
    return (
      <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 14, height: 14, borderWidth: 1.5, borderColor: color, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] }}>
          <View style={{ width: 5, height: 5, backgroundColor: color }} />
        </View>
      </View>
    );
  if (tab === 'Food')
    return (
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
    );
  if (tab === 'Money')
    return (
      <View style={{ height: 20, justifyContent: 'center', gap: 2 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 18, height: 5, borderRadius: 2.5, borderWidth: 1.5, borderColor: color }} />
        ))}
      </View>
    );
  if (tab === 'Status')
    return (
      <View style={{ height: 20, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
        {[8, 14, 20].map((h) => (
          <View key={h} style={{ width: 5, height: h, borderRadius: 1.5, backgroundColor: color }} />
        ))}
      </View>
    );
  return (
    <View style={{ height: 20, justifyContent: 'center', gap: 4 }}>
      {[20, 20, 12].map((w, i) => (
        <View key={i} style={{ width: w, height: 2.5, borderRadius: 1.5, backgroundColor: color }} />
      ))}
    </View>
  );
}

/** Where the Shortcuts automation lands: the lock screen for a locked app, or straight back to the app when it is free. */
function Gate({ s, app, onClose }: { s: State; app: string; onClose: () => void }) {
  const p = gateTarget(s, app);
  const current = s.day === dayKey(new Date()); // wait for the midnight rollover before deciding anything
  const locked = !!p && s.locked.includes(p.id);
  const [stuck, setStuck] = useState(false);
  const free = current && !!p && !locked;
  useEffect(() => {
    if (!free) return;
    writeGateFile(gateFile(s)); // today's line must be on disk before going back, or the automation bounces again
    if (Platform.OS === 'web') return setStuck(true);
    Linking.openURL(`${slug(app)}://`).then(onClose, () => setStuck(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free]);
  if (!current || (free && !stuck)) return null;

  const tries = p ? s.attempts[p.id] ?? 0 : 0;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,6,9,0.98)', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }]}>
      {locked ? (
        <>
          <Label color={C.danger} style={{ letterSpacing: 6, fontSize: 13 }}>
            Locked
          </Label>
          <Text style={{ fontFamily: F.black, color: C.text, fontSize: 40, textAlign: 'center', textTransform: 'uppercase' }}>{p!.title}</Text>
          <Text style={[st.body, { textAlign: 'center' }]}>You missed a day, so this is off limits today. Clear every quest today and it opens again tomorrow.</Text>
          <Text style={[st.num, { color: C.danger, fontWeight: '700', textAlign: 'center' }]}>
            Attempt {tries} today{tries <= GATE_MAX ? `  ·  −${GATE_XP} XP` : '  ·  no more XP taken today'}
          </Text>
        </>
      ) : (
        <Text style={[st.body, { textAlign: 'center' }]}>
          {p ? `${p.title} is not locked today. Switch back to it.` : `Nothing here is named “${app}”. Add it on the Quests tab under Privileges, spelled the same way.`}
        </Text>
      )}
      <Btn label={locked ? 'Back to my quests' : 'Close'} onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 10 }} />
    </View>
  );
}

/** "+15 XP" drifting up from the bottom each time XP changes. */
function XpFloat({ amount, bottom }: { amount: number; bottom: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1100, useNativeDriver: true }).start();
  }, [t]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        alignSelf: 'center',
        bottom,
        opacity: t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) }],
      }}
    >
      <Text style={{ fontFamily: F.black, color: amount < 0 ? C.danger : C.accent, fontSize: 24, letterSpacing: 1 }}>
        {amount < 0 ? `−${-amount}` : `+${amount}`} XP
      </Text>
    </Animated.View>
  );
}

// A plain overlay, not a Modal: iOS cannot present a second Modal while a sheet is still closing.
function LevelUpOverlay({ info, onClose }: { info: LevelUp; onClose: () => void }) {
  const scale = useRef(new Animated.Value(0.5)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    scale.setValue(0.5);
    fade.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [info, scale, fade]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss level up"
        style={{ flex: 1, backgroundColor: 'rgba(5,6,9,0.95)', alignItems: 'center', justifyContent: 'center', padding: 32 }}
      >
        <Animated.View style={{ alignItems: 'center', transform: [{ scale }] }}>
          <Text style={{ fontFamily: F.display, color: C.accent, fontSize: 20, letterSpacing: 8, textTransform: 'uppercase' }}>{info.rankUp ? 'Rank up' : 'Level up'}</Text>
          <Text style={{ fontFamily: F.black, color: C.text, fontSize: 112, lineHeight: 130 }}>
            {info.level}
          </Text>
          <View style={[st.row, { gap: 12, marginTop: 4 }]}>
            <RankBadge rank={info.rank} color={info.color} size={52} />
            <Text style={{ fontFamily: F.display, color: info.color, fontSize: 20, letterSpacing: 2.5, textTransform: 'uppercase' }}>{info.title}</Text>
          </View>
          <Text style={[st.dim, { marginTop: 36 }]}>Tap to continue</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
