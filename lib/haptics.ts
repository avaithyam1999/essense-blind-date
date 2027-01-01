import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

// Haptics are a nice-to-have: never let them throw (web, old devices).
export const haptic = {
  tap() {
    if (Platform.OS === "web") return;
    Haptics.selectionAsync().catch(() => {});
  },
  soft() {
    if (Platform.OS === "web") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  success() {
    if (Platform.OS === "web") return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  warn() {
    if (Platform.OS === "web") return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};
