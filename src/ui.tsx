import { ReactNode, useEffect, useRef } from 'react';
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
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';

export const C = {
  bg: '#0D0E12',
  card: '#16181F',
  raised: '#1E212B',
  line: '#2A2D3A',
  text: '#F2F0EA',
  dim: '#8B8FA3',
  accent: '#FFB02E',
  danger: '#FF6B5E',
};

export const AREA_COLORS = ['#5BD68A', '#5AA9FF', '#2DD4BF', '#FF6B5E', '#B48CFF', '#FFB02E', '#FF7AB6', '#C7D36F'];

export function buzz(strong = false) {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function Bar({ value, color = C.accent, height = 6 }: { value: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const anim = useRef(new Animated.Value(v)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: v, duration: 350, useNativeDriver: false }).start();
  }, [v, anim]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: C.line, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height,
          borderRadius: height,
          backgroundColor: color,
          width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.card, style]}>{children}</View>;
}

export function Label({ children, color = C.dim }: { children: ReactNode; color?: string }) {
  return <Text style={[st.label, { color }]}>{children}</Text>;
}

export function Chip({ label, on, color = C.accent, onPress }: { label: string; on: boolean; color?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[st.chip, on && { backgroundColor: color, borderColor: color }]}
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
  const bg = kind === 'solid' ? C.accent : 'transparent';
  const fg = kind === 'solid' ? C.bg : kind === 'danger' ? C.danger : C.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        st.btn,
        { backgroundColor: bg, borderColor: kind === 'solid' ? C.accent : kind === 'danger' ? C.danger : C.line },
        (pressed || disabled) && { opacity: 0.5 },
        style,
      ]}
    >
      <Text style={[st.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={C.dim} selectionColor={C.accent} {...props} style={[st.field, props.style]} />;
}

export function Check({ done, color, partial }: { done: boolean; color: string; partial?: number }) {
  return (
    <View style={[st.check, { borderColor: color }, done && { backgroundColor: color }]}>
      {done ? <Text style={st.tick}>✓</Text> : partial ? <Text style={[st.partial, { color }]}>{partial}</Text> : null}
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,6,9,0.6)' }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={st.sheet}>
          <View style={st.sheetHead}>
            <Text style={st.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Text style={{ color: C.dim, fontSize: 16 }}>Close</Text>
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
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.line },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  chip: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: C.line },
  chipText: { color: C.text, fontSize: 14, fontWeight: '600' },
  btn: { minHeight: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnText: { fontSize: 16, fontWeight: '700' },
  field: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.bg,
    color: C.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: C.bg, fontSize: 16, fontWeight: '900' },
  partial: { fontSize: 12, fontWeight: '800' },
  sheet: {
    backgroundColor: C.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: C.line,
    padding: 20,
    maxHeight: '88%',
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { color: C.text, fontSize: 20, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  h1: { color: C.text, fontSize: 28, fontWeight: '800' },
  body: { color: C.text, fontSize: 16 },
  dim: { color: C.dim, fontSize: 13 },
  num: { fontVariant: ['tabular-nums'] },
});
