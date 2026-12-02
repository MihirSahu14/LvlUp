import { Children, ReactNode, useEffect, useRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';

// The look: brass on obsidian. Engraved capitals for anything the game "says" (levels, ranks, headings, buttons),
// the system font for anything the player reads or types. Sharp corners, hairline rules, and one shape: the diamond.
export const C = {
  bg: '#0B0B0E',
  card: '#121217',
  raised: '#1B1B22',
  line: '#2B2B34',
  text: '#EDE7DA',
  dim: '#918C7F',
  accent: '#C8A55A',
  accentSoft: 'rgba(200,165,90,0.10)',
  rule: 'rgba(200,165,90,0.38)',
  danger: '#D0605A',
  dangerSoft: 'rgba(208,96,90,0.12)',
};

export const F = { display: 'Cinzel_700Bold', black: 'Cinzel_900Black' };

export const AREA_COLORS = ['#5FA883', '#6A93D8', '#C8574E', '#C77BA0', '#48A69E', '#A9AD62', '#C8A55A', '#9480CC'];
export const GRADE_COLOR: Record<string, string> = { S: '#C8A55A', A: '#5FA883', B: '#6A93D8', C: '#9480CC', D: '#B37D4E', E: '#6B6B75', '-': '#2B2B34' };

export function buzz(strong = false) {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function Bar({ value, color = C.accent, height = 4 }: { value: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const anim = useRef(new Animated.Value(v)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: v, duration: 350, useNativeDriver: false }).start();
  }, [v, anim]);
  return (
    <View style={{ height, backgroundColor: C.line, overflow: 'hidden' }}>
      <Animated.View style={{ height, backgroundColor: color, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.card, style]}>{children}</View>;
}

/** A panel with brass corner brackets. Reserved for the few things that matter most on a screen. */
export function Frame({ children, style, color = C.accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; color?: string }) {
  const arm = 12;
  const corner = (pos: ViewStyle, edges: ViewStyle): ViewStyle => ({ position: 'absolute', width: arm, height: arm, borderColor: color, ...pos, ...edges });
  return (
    <View style={[{ backgroundColor: C.card, padding: 18 }, style]}>
      <View pointerEvents="none" style={corner({ top: 0, left: 0 }, { borderTopWidth: 1.5, borderLeftWidth: 1.5 })} />
      <View pointerEvents="none" style={corner({ top: 0, right: 0 }, { borderTopWidth: 1.5, borderRightWidth: 1.5 })} />
      <View pointerEvents="none" style={corner({ bottom: 0, left: 0 }, { borderBottomWidth: 1.5, borderLeftWidth: 1.5 })} />
      <View pointerEvents="none" style={corner({ bottom: 0, right: 0 }, { borderBottomWidth: 1.5, borderRightWidth: 1.5 })} />
      {children}
    </View>
  );
}

export function Label({ children, color = C.dim, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[st.label, { color }, style]}>{children}</Text>;
}

/** Section heading: diamond, engraved name, a rule running to the right edge, optional trailing text. */
export function Heading({ children, color = C.accent, right }: { children: ReactNode; color?: string; right?: ReactNode }) {
  return (
    <View style={[st.row, { gap: 10, paddingHorizontal: 2 }]}>
      <Dot color={color} />
      <Text style={st.h2}>{children}</Text>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.rule }} />
      {right}
    </View>
  );
}

export function Chip({ label, on, color = C.accent, onPress }: { label: string; on: boolean; color?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [st.chip, on && { backgroundColor: color, borderColor: color }, pressed && { opacity: 0.6 }]}
    >
      <Text style={[st.chipText, on && { color: C.bg }]}>{label}</Text>
    </Pressable>
  );
}

export function Btn({
  label,
  onPress,
  kind = 'solid',
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'solid' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'solid' ? C.bg : kind === 'danger' ? C.danger : C.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        st.btn,
        { backgroundColor: kind === 'solid' ? C.accent : 'transparent', borderColor: kind === 'danger' ? C.danger : kind === 'solid' ? C.accent : C.rule },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.35 },
        style,
      ]}
    >
      <Text style={[st.btnText, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {label.toUpperCase()}
      </Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={C.dim} selectionColor={C.accent} {...props} style={[st.field, props.style]} />;
}

/** Diamond checkbox. It pops when the quest completes. */
export function Check({ done, color, partial }: { done: boolean; color: string; partial?: number }) {
  const pop = useRef(new Animated.Value(1)).current;
  const was = useRef(done);
  useEffect(() => {
    if (done && !was.current) {
      pop.setValue(0.5);
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 220, useNativeDriver: true }).start();
    }
    was.current = done;
  }, [done, pop]);
  return (
    <Animated.View style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }] }}>
      <View style={[st.check, { borderColor: color }, done && { backgroundColor: color }]} />
      {done ? <Text style={st.tick}>✓</Text> : partial ? <Text style={[st.partial, { color }]}>{partial}</Text> : null}
    </Animated.View>
  );
}

/** Segmented bar. The slanted cells and the diamond are the app's two shapes. */
export function Gauge({ value, segments = 20, color = C.accent, height = 7 }: { value: number; segments?: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const lit = v >= 1 ? segments : v > 0 ? Math.min(segments - 1, Math.max(1, Math.round(v * segments))) : 0;
  return (
    <View style={{ flexDirection: 'row', gap: 3, paddingHorizontal: 2 }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}>
      {Array.from({ length: segments }, (_, i) => (
        <View key={i} style={{ flex: 1, height, backgroundColor: i < lit ? color : C.line, transform: [{ skewX: '-22deg' }] }} />
      ))}
    </View>
  );
}

/** One cell per quest, lit in its area colour when done. */
export function Pips({ items, height = 10 }: { items: { color: string; done: boolean }[]; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3, paddingHorizontal: 2 }}>
      {items.map((it, i) => (
        <View key={i} style={{ flex: 1, height, backgroundColor: it.done ? it.color : C.line, transform: [{ skewX: '-22deg' }] }} />
      ))}
    </View>
  );
}

/** Rank crest: a diamond inside a hairline diamond, with the letter engraved in the middle. */
export function RankBadge({ rank, color, size = 44, dim }: { rank: string; color: string; size?: number; dim?: boolean }) {
  const outer = size / Math.SQRT2;
  const inner = outer - Math.max(6, size / 7);
  const c = dim ? C.line : color;
  const diamond = (side: number, extra: ViewStyle): ViewStyle => ({ position: 'absolute', width: side, height: side, transform: [{ rotate: '45deg' }], ...extra });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={diamond(outer, { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: c })} />
      <View style={diamond(inner, { borderWidth: Math.max(1.5, size / 30), borderColor: c, backgroundColor: dim ? 'transparent' : `${color}1F` })} />
      <Text style={{ fontFamily: F.black, color: dim ? C.dim : color, fontSize: size * 0.34 }}>{rank}</Text>
    </View>
  );
}

export function Dot({ color }: { color: string }) {
  return <View style={{ width: 7, height: 7, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />;
}

/** A list container: rows share one surface and are split by hairlines. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[st.group, style]}>
      {Children.toArray(children).map((c, i) => (
        <View key={i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
          {c}
        </View>
      ))}
    </View>
  );
}

export function Banner({
  children,
  tone = 'accent',
  actions,
}: {
  children: ReactNode;
  tone?: 'accent' | 'danger' | 'plain';
  actions?: { label: string; onPress: () => void; primary?: boolean }[];
}) {
  const bg = tone === 'accent' ? C.accentSoft : tone === 'danger' ? C.dangerSoft : C.card;
  return (
    <View style={{ backgroundColor: bg, borderWidth: StyleSheet.hairlineWidth, borderColor: tone === 'danger' ? C.danger : C.rule, padding: 14, gap: 12 }}>
      <Text style={[st.body, { fontSize: 15, lineHeight: 21 }]}>{children}</Text>
      {actions && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {actions.map((a) => (
            <Btn key={a.label} label={a.label} onPress={a.onPress} kind={a.primary ? 'solid' : 'ghost'} style={{ minHeight: 42, flex: 1 }} />
          ))}
        </View>
      )}
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(4,4,6,0.7)' }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={st.sheet}>
          <View style={st.sheetHead}>
            <Text style={st.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Label color={C.accent}>Close</Label>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 28 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const st = StyleSheet.create({
  card: { backgroundColor: C.card, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  label: { fontFamily: F.display, fontSize: 10.5, letterSpacing: 1.8, textTransform: 'uppercase' },
  chip: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 2, borderWidth: 1, borderColor: C.line },
  chipText: { color: C.text, fontSize: 14, fontWeight: '600' },
  btn: { minHeight: 48, borderRadius: 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnText: { fontFamily: F.display, fontSize: 13, letterSpacing: 1.6 },
  field: {
    minHeight: 46,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.bg,
    color: C.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  check: { position: 'absolute', width: 19, height: 19, borderWidth: 1.5, transform: [{ rotate: '45deg' }] },
  tick: { color: C.bg, fontSize: 13, fontWeight: '900' },
  partial: { fontSize: 10, fontWeight: '800' },
  group: { backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  questRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  sheet: {
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.accent,
    padding: 20,
    maxHeight: '88%',
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { fontFamily: F.display, color: C.text, fontSize: 18, letterSpacing: 1.2, textTransform: 'uppercase', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  h1: { fontFamily: F.display, color: C.text, fontSize: 24, letterSpacing: 2.5, textTransform: 'uppercase' },
  h2: { fontFamily: F.display, color: C.text, fontSize: 14, letterSpacing: 2.2, textTransform: 'uppercase' },
  display: { fontFamily: F.black, color: C.text },
  body: { color: C.text, fontSize: 16 },
  dim: { color: C.dim, fontSize: 13 },
  num: { fontVariant: ['tabular-nums'] },
});
