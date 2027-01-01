import type { PropsWithChildren } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { theme } from "@/lib/theme";

export function Card({ children, style, night }: PropsWithChildren<{ style?: ViewStyle | ViewStyle[]; night?: boolean }>) {
  return <View style={[styles.card, night ? styles.night : [styles.day, theme.shadow.card], style as ViewStyle]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: theme.radius.card, padding: 22 },
  day: { backgroundColor: "#FFFFFF" },
  night: { backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: theme.colors.nightLine },
});
