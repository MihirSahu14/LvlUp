import { Platform } from 'react-native';
import * as N from 'expo-notifications';
import { State, atStake, remaining } from './game';

if (Platform.OS !== 'web') {
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export async function askForReminders(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await N.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Throw away every scheduled reminder and plan them again from the current state. */
export async function syncReminders(s: State, now = new Date()) {
  if (Platform.OS === 'web') return;
  try {
    await N.cancelAllScheduledNotificationsAsync();
    if (!s.settings.reminders || !(await N.getPermissionsAsync()).granted) return;

    await N.scheduleNotificationAsync({
      content: { title: 'Daily quests are ready', body: 'Open LvlUp and clear the first one.' },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: s.settings.morningHour, minute: 0 },
    });

    // Tonight says exactly what is left. The next evenings cover days the app is never opened.
    const left = remaining(s);
    const stake = atStake(s).map((p) => p.title).join(', ');
    const lose = stake ? ` Miss it and you lose: ${stake}.` : '';
    for (let i = 0; i < 4; i++) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, s.settings.eveningHour, 0, 0);
      if (date <= now || (i === 0 && left === 0)) continue;
      const body =
        i === 0
          ? `${left} more quest${left === 1 ? '' : 's'} to keep today.${s.streak ? ` Your ${s.streak}-day streak is on the line.` : ''}${lose}`
          : `Your quests are waiting.${lose || ' Miss the day and a penalty is added.'}`;
      await N.scheduleNotificationAsync({
        content: { title: i === 0 ? 'Day is not safe yet' : 'You have not checked in', body },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date },
      });
    }
  } catch {
    // Reminders are a bonus; the app works without them.
  }
}
