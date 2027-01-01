// Notifications about dates.
// - Push (from the server): "we found someone", "it's a date", "it's mutual".
//   Needs the phone's Expo push token saved on the profile.
// - Local (scheduled on this phone): outfit time 2 hours before, the name
//   reveal 15 minutes before. These work even if push isn't set up yet.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { supabase } from "./supabase";
import type { DateView } from "./home";

export const notificationsSupported = Platform.OS !== "web";
const SCHEDULED = "essense:date-notes";

if (notificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function channels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("dates", {
    name: "Your dates",
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: "#C9A46A",
  });
  await Notifications.setNotificationChannelAsync("daily", {
    name: "Daily questions",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function hasPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  return (await Notifications.getPermissionsAsync().catch(() => ({ granted: false }))).granted;
}

// Ask once, at a moment where it obviously helps (after saying yes to a date,
// or turning on the daily reminder). Returns whether we're allowed.
export async function askPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (granted) {
    await channels().catch(() => {});
    void registerPushToken();
  }
  return granted;
}

// Saves this phone's push token on the profile. Quietly does nothing until the
// app has an EAS project id (set by `eas init`) or when permission is missing.
export async function registerPushToken(): Promise<void> {
  if (!notificationsSupported || !(await hasPermission())) return;
  const projectId =
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
    (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
  if (!projectId) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user || !token) return;
    await supabase.from("profiles").update({ push_token: token }).eq("id", auth.user.id);
  } catch {
    // Simulators and unsigned builds can't get a token. Local notes still work.
  }
}

interface Scheduled {
  id: string;
  starts_at: string;
}

// Keep the outfit and reveal notes in step with the date on Home: schedule
// them once a date is confirmed, drop them if it's cancelled or moved.
export async function syncDateNotes(date: DateView | null): Promise<void> {
  if (!notificationsSupported || !(await hasPermission())) return;
  const raw = await AsyncStorage.getItem(SCHEDULED).catch(() => null);
  const prev: Scheduled | null = raw ? JSON.parse(raw) : null;
  const live = date && (date.phase === "confirmed" || date.phase === "outfits") ? date : null;

  if (prev && (!live || prev.id !== live.id || prev.starts_at !== live.starts_at)) {
    await Notifications.cancelScheduledNotificationAsync(`outfit-${prev.id}`).catch(() => {});
    await Notifications.cancelScheduledNotificationAsync(`reveal-${prev.id}`).catch(() => {});
    await AsyncStorage.removeItem(SCHEDULED).catch(() => {});
  }
  if (!live || (prev && prev.id === live.id && prev.starts_at === live.starts_at)) return;

  await channels().catch(() => {});
  const start = new Date(live.starts_at).getTime();
  const notes = [
    {
      id: `outfit-${live.id}`,
      at: start - 2 * 60 * 60 * 1000,
      title: "Outfit time",
      body: "Tell your date what you'll be wearing so they can spot you.",
    },
    {
      id: `reveal-${live.id}`,
      at: start - 15 * 60 * 1000,
      title: "Their name is in",
      body: "Open Essense to see who you're meeting. Check in when you get there.",
    },
  ];
  for (const n of notes) {
    if (n.at <= Date.now() + 30_000) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { screen: "home" } },
      trigger: { date: new Date(n.at), channelId: "dates" },
    }).catch(() => {});
  }
  await AsyncStorage.setItem(SCHEDULED, JSON.stringify({ id: live.id, starts_at: live.starts_at })).catch(() => {});
}

export function onNotificationTap(go: () => void): () => void {
  if (!notificationsSupported) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener(() => go());
  return () => sub.remove();
}
