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
      contentContainerStyle={[padded && styles.pad, styles.scrollGrow, contentStyle]}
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
      <Glow color="217,163,91" size={420} top={-190} right={-170} strength={0.16} />
      <Glow color="122,58,94" size={520} bottom={-260} left={-220} strength={0.3} />
    </View>
  );
}

// A soft radial glow, faked with stacked circles that fade outward (no blur
// is available on every platform).
function Glow({ color, size, strength, ...pos }: { color: string; size: number; strength: number; top?: number; right?: number; bottom?: number; left?: number }) {
  const rings = 20;
  return (
    <View style={[styles.glowBox, { width: size, height: size }, pos]}>
      {Array.from({ length: rings }).map((_, i) => {
        const d = size * (1 - i / rings);
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: `rgba(${color},${((strength / rings) * 1.5).toFixed(4)})`,
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  glowBox: { position: "absolute", alignItems: "center", justifyContent: "center" },
  root: { flex: 1 },
  grow: { flexGrow: 1, flex: 1 },
  // flex: 1 on a ScrollView's content stops it scrolling on phones; flexGrow
  // alone lets short screens fill the height and long ones scroll.
  scrollGrow: { flexGrow: 1 },
  pad: { paddingHorizontal: 24, paddingVertical: 16 },
});
