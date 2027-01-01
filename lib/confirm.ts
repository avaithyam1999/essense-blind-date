import { Alert, Platform } from "react-native";

// A yes/no question that works on phones and on the web build.
export function confirm(title: string, message: string, yes: string, destructive = false): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(typeof window !== "undefined" ? window.confirm(`${title}\n\n${message}`) : false);
  }
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: yes, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ])
  );
}
