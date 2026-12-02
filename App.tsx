import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Manage } from './src/Manage';
import { Status } from './src/Status';
import { Today } from './src/Today';
import { LevelUp, useGame } from './src/store';
import { C, Label, st } from './src/ui';

const TABS = ['Today', 'Status', 'Quests'] as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const insets = useSafeAreaInsets();
  const { state, act, problem, levelUp, clearLevelUp } = useGame();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Today');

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
      <View style={{ flex: 1 }}>
        {tab === 'Today' && <Today s={state} act={act} />}
        {tab === 'Status' && <Status s={state} act={act} />}
        {tab === 'Quests' && <Manage s={state} act={act} />}
      </View>
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, paddingBottom: insets.bottom }}
      >
        {TABS.map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: tab === t ? C.accent : 'transparent' }} />
            <Text style={{ color: tab === t ? C.text : C.dim, fontWeight: '700', fontSize: 14 }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {levelUp && <LevelUpOverlay info={levelUp} onClose={clearLevelUp} />}
    </View>
  );
}

// A plain overlay, not a Modal: iOS cannot present a second Modal while a sheet is still closing.
function LevelUpOverlay({ info, onClose }: { info: LevelUp; onClose: () => void }) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    scale.setValue(0.6);
    Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [info, scale]);

  return (
    <Pressable
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="Dismiss level up"
      style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,6,9,0.94)', alignItems: 'center', justifyContent: 'center', padding: 32 }]}
    >
      <Animated.View style={{ alignItems: 'center', gap: 10, transform: [{ scale }] }}>
        <Label color={C.accent}>{info.rankUp ? 'Rank up' : 'Level up'}</Label>
        <Text style={{ color: C.text, fontSize: 88, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{info.level}</Text>
        <View style={{ borderWidth: 2, borderColor: info.color, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 6 }}>
          <Text style={{ color: info.color, fontSize: 20, fontWeight: '900' }}>
            Rank {info.rank} · {info.title}
          </Text>
        </View>
        <Text style={[st.dim, { marginTop: 18 }]}>Tap to continue</Text>
      </Animated.View>
    </Pressable>
  );
}
