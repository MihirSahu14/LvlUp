import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { State, dayKey, hydrate, levelFor, rankFor, rollover, setSleep } from './game';
import { syncReminders } from './notify';
import { fetchWhoopSleep } from './whoop';

const KEY = 'levelup:v1';
const today = () => dayKey(new Date());

export type LevelUp = { level: number; rank: string; title: string; color: string; rankUp: boolean };
export type Act = (fn: (s: State) => State) => void;

export function useGame() {
  const [state, setState] = useState<State | null>(null);
  const [problem, setProblem] = useState<'load' | 'save' | null>(null);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const [gain, setGain] = useState<{ amount: number; key: number } | null>(null);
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
      if (next.xp !== prev.xp) setGain({ amount: next.xp - prev.xp, key: Date.now() });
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

  /** Pull sleep and recovery from WHOOP. Returns a short message for the user. */
  const syncWhoop = useCallback(async () => {
    const recs = await fetchWhoopSleep();
    const days = Object.keys(recs);
    if (!days.length) return 'WHOOP has no scored sleep yet. Try again after your sleep finishes processing.';
    act((s) => {
      const changed = days.some((d) => JSON.stringify(s.sleep[d]) !== JSON.stringify(recs[d]));
      // setSleep on today re-checks the Sleep quest; older days are just stored.
      return changed ? setSleep({ ...s, sleep: { ...s.sleep, ...recs } }, s.day, recs[s.day] ?? s.sleep[s.day] ?? null) : s;
    });
    return `Synced ${days.length} night${days.length === 1 ? '' : 's'} from WHOOP.`;
  }, [act]);
  const lastWhoop = useRef(0);

  // Notice midnight while the app is open or when it comes back to the front.
  useEffect(() => {
    const tick = () => {
      act((s) => s);
      if (Date.now() - lastWhoop.current > 30 * 60_000) {
        lastWhoop.current = Date.now();
        syncWhoop().catch(() => {}); // not connected or offline: the Sleep quest stays manual
      }
    };
    tick();
    const sub = AppState.addEventListener('change', (a) => a === 'active' && tick());
    const timer = setInterval(tick, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [act, syncWhoop]);

  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => syncReminders(state), 1500);
    return () => clearTimeout(t);
  }, [state]);

  return { state, act, problem, levelUp, clearLevelUp: () => setLevelUp(null), syncWhoop, gain };
}
