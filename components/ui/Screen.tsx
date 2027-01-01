import type { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { theme } from "@/lib/theme";

interface Props {
  mood?: "day" | "night";
  scroll?: boolean;
  keyboard?: boolean;
  padded?: boolean;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  edges?: ("top" | "bottom" | "left" | "right")[];
}

// Every screen sits in one of these. Night screens get the plum gradient and
// a soft candlelight glow; day screens are warm paper.
export function Screen({
  mood = "day",
  scroll,
  keyboard,
  padded = true,
  style,
  contentStyle,
  edges = ["top", "bottom"],
  children,
}: PropsWithChildren<Props>) {
  const inner = scroll ? (
    <ScrollView
      contentContainerStyle={[padded && styles.pad, styles.grow, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.grow, padded && styles.pad, contentStyle]}>{children}</View>
  );

  const body = keyboard ? (
    <KeyboardAvoidingView style={styles.grow} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {inner}
    </KeyboardAvoidingView>
  ) : (
    inner
  );

  return (
    <View style={[styles.root, { backgroundColor: mood === "night" ? theme.colors.nightDeep : theme.colors.bg }, style]}>
      <StatusBar style={mood === "night" ? "light" : "dark"} />
      {mood === "night" && <NightBackdrop />}
      <SafeAreaView style={styles.grow} edges={edges}>
        {body}
      </SafeAreaView>
    </View>
  );
}

export function NightBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={["#3A1A31", theme.colors.night, theme.colors.nightDeep]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.glow, styles.glowGold]} />
      <View style={[styles.glow, styles.glowPlum]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flexGrow: 1, flex: 1 },
  pad: { paddingHorizontal: 24, paddingVertical: 16 },
  glow: { position: "absolute", borderRadius: 999 },
  glowGold: { width: 360, height: 360, top: -140, right: -120, backgroundColor: "rgba(217,163,91,0.16)" },
  glowPlum: { width: 420, height: 420, bottom: -200, left: -160, backgroundColor: "rgba(122,58,94,0.28)" },
});
