// A gentle daily nudge when new questions are ready. Local notifications
// only: scheduled on the phone, no server, no push token.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

const KEY = "essense:reminder";
const ASKED = "essense:reminder-asked";
export const REMINDER_HOUR = 19;

export const remindersSupported = Platform.OS !== "web";

const LINES = [
  "Ten new questions are waiting. One of them is a this-or-that you'll have opinions about.",
  "Today's questions are ready. Five minutes, and we get to know you a little better.",
  "New questions are in. Your future date thanks you.",
];

export async function reminderEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY).catch(() => null)) === "on";
}

export async function wasAsked(): Promise<boolean> {
  return (await AsyncStorage.getItem(ASKED).catch(() => null)) === "yes";
}

export async function markAsked(): Promise<void> {
  await AsyncStorage.setItem(ASKED, "yes").catch(() => {});
}

// Returns false if the person declined notification permission.
export async function enableReminder(): Promise<boolean> {
  if (!remindersSupported) return false;
  await markAsked();
  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("daily", {
      name: "Daily questions",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: { title: "Essense", body: LINES[new Date().getDate() % LINES.length] },
    trigger: { hour: REMINDER_HOUR, minute: 0, repeats: true, channelId: "daily" },
  });
  await AsyncStorage.setItem(KEY, "on");
  return true;
}

export async function disableReminder(): Promise<void> {
  if (remindersSupported) await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await AsyncStorage.setItem(KEY, "off").catch(() => {});
}
