import { useRef } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, type ViewStyle } from "react-native";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";

type Variant = "primary" | "secondary" | "ghost" | "ghostNight" | "light" | "gold" | "danger";

interface Props {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  small?: boolean;
  accessibilityHint?: string;
}

// The one button. Springs slightly on press and ticks the haptic engine.
export function Button({ label, onPress, variant = "primary", disabled, loading, style, small, accessibilityHint }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const inactive = disabled || loading;

  function to(v: number) {
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  }

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!inactive, busy: !!loading }}
        disabled={inactive}
        onPressIn={() => to(0.97)}
        onPressOut={() => to(1)}
        onPress={() => {
          haptic.soft();
          onPress?.();
        }}
        style={[styles.base, small && styles.small, VARIANTS[variant], inactive && (variant === "gold" ? styles.goldInactive : styles.inactive)]}
      >
        {loading ? (
          <ActivityIndicator color={TEXT[variant]} />
        ) : (
          <Text maxFontSizeMultiplier={1.4} style={[styles.text, small && styles.smallText, { color: inactive && variant === "gold" ? theme.colors.onNightMuted : TEXT[variant] }]}>{label}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const VARIANTS: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: theme.colors.accent },
  secondary: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: theme.colors.border },
  ghost: { backgroundColor: "transparent" },
  ghostNight: { backgroundColor: "transparent" },
  light: { backgroundColor: theme.colors.onNight },
  gold: { backgroundColor: theme.colors.gold },
  danger: { backgroundColor: theme.colors.danger },
};

const TEXT: Record<Variant, string> = {
  primary: "#FFFFFF",
  secondary: theme.colors.textPrimary,
  ghost: theme.colors.accent,
  ghostNight: theme.colors.onNightSoft,
  light: theme.colors.night,
  gold: theme.colors.nightDeep,
  danger: "#FFFFFF",
};

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: theme.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  small: { minHeight: 44, paddingHorizontal: 18 },
  inactive: { opacity: 0.45 },
  goldInactive: { backgroundColor: "rgba(217,163,91,0.14)", borderWidth: 1, borderColor: "rgba(217,163,91,0.28)" },
  text: { fontFamily: theme.fonts.bodySemi, fontSize: 16, letterSpacing: 0.2 },
  smallText: { fontSize: 14 },
});
