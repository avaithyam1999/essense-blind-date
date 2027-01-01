import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { theme } from "@/lib/theme";

// A thin bar that glides to its new value.
export function ProgressBar({ value, night }: { value: number; night?: boolean }) {
  const v = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: value, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, value]);
  return (
    <View style={[styles.track, night && styles.trackNight]}>
      <Animated.View
        style={[
          styles.fill,
          night && styles.fillNight,
          { width: v.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"], extrapolate: "clamp" }) },
        ]}
      />
    </View>
  );
}

// Segmented dots, e.g. "question 3 of 10".
export function Segments({ total, done, night }: { total: number; done: number; night?: boolean }) {
  return (
    <View style={styles.segRow}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.seg,
            { backgroundColor: night ? theme.colors.nightLine : theme.colors.border },
            i < done && { backgroundColor: night ? theme.colors.gold : theme.colors.accent },
            i === done && { backgroundColor: night ? "rgba(217,163,91,0.45)" : "rgba(91,42,69,0.35)" },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: 2, backgroundColor: theme.colors.border, overflow: "hidden" },
  trackNight: { backgroundColor: theme.colors.nightLine },
  fill: { height: 4, borderRadius: 2, backgroundColor: theme.colors.accent },
  fillNight: { backgroundColor: theme.colors.gold },
  segRow: { flexDirection: "row", gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
});
