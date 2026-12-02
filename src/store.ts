import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { State, dayKey, hydrate, levelFor, rankFor, rollover } from './game';
import { syncReminders } from './notify';

const KEY = 'levelup:v1';
const today = () => dayKey(new Date());

export type LevelUp = { level: number; rank: string; title: string; color: string; rankUp: boolean };
export type Act = (fn: (s: State) => State) => void;

export function useGame() {
  const [state, setState] = useState<State | null>(null);
  const [problem, setProblem] = useState<'load' | 'save' | null>(null);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const ref = useRef<State | null>(null);

  const commit = useCallback((next: State) => {
    ref.current = next;
    setState(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).then(
      () => setProblem(null),
      () => setProblem('save'),
    );
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(async (raw) => {
        let parsed: unknown = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch {}
        const ok = !!parsed && (parsed as State).v === 1 && Array.isArray((parsed as State).quests);
        if (raw && !ok) await AsyncStorage.setItem(`${KEY}:backup`, raw); // never silently overwrite a save we cannot read
        commit(hydrate(parsed, today()));
      })
      .catch(() => setProblem('load')); // nothing is written, so the old save stays intact
  }, [commit]);

  const act: Act = useCallback(
    (fn) => {
      const prev = ref.current;
      if (!prev) return;
      const next = fn(rollover(prev, today()));
      if (next === prev) return;
      commit(next);
      const a = levelFor(prev.xp).level;
      const b = levelFor(next.xp).level;
      if (b > a) {
        const r = rankFor(b);
        setLevelUp({ level: b, rank: r.rank, title: r.title, color: r.color, rankUp: r.rank !== rankFor(a).rank });
        if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    },
    [commit],
  );

  // Notice midnight while the app is open or when it comes back to the front.
  useEffect(() => {
    const tick = () => act((s) => s);
    const sub = AppState.addEventListener('change', (a) => a === 'active' && tick());
    const timer = setInterval(tick, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [act]);

  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => syncReminders(state), 1500);
    return () => clearTimeout(t);
  }, [state]);

  return { state, act, problem, levelUp, clearLevelUp: () => setLevelUp(null) };
}
