import { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";

interface Props {
  label: string;
  sub?: string;
  emoji?: string;
  selected?: boolean;
  onPress: () => void;
  style?: ViewStyle;
  night?: boolean;
  compact?: boolean;
}

// A tappable answer. Full-width card by default, pill when compact.
export function Choice({ label, sub, emoji, selected, onPress, style, night, compact }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 50, bounciness: 8 }).start();
  return (
    <Animated.View style={[{ transform: [{ scale }] }, compact && styles.compactWrap, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: !!selected }}
        accessibilityLabel={sub ? `${label}. ${sub}` : label}
        onPressIn={() => spring(0.96)}
        onPressOut={() => spring(1)}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[
          compact ? styles.pill : styles.card,
          night ? styles.night : styles.day,
          selected && (night ? styles.nightSelected : styles.daySelected),
        ]}
      >
        {emoji ? <Text style={compact ? styles.emojiSmall : styles.emoji}>{emoji}</Text> : null}
        <View style={compact ? undefined : styles.textCol}>
          <Text maxFontSizeMultiplier={1.6}
            style={[
              compact ? styles.pillText : styles.label,
              { color: night ? theme.colors.onNight : theme.colors.textPrimary },
              selected && !night && { color: "#FFFFFF" },
              selected && night && { color: theme.colors.nightDeep },
            ]}
          >
            {label}
          </Text>
          {sub && !compact ? (
            <Text maxFontSizeMultiplier={1.8}
              style={[
                styles.sub,
                { color: night ? theme.colors.onNightSoft : theme.colors.textSecondary },
                selected && !night && { color: "rgba(255,255,255,0.8)" },
                selected && night && { color: theme.colors.night },
              ]}
            >
              {sub}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: theme.radius.control,
    borderWidth: 1.5,
  },
  compactWrap: {},
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: theme.radius.pill,
    borderWidth: 1.5,
  },
  day: { backgroundColor: "#FFFFFF", borderColor: theme.colors.border },
  daySelected: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
  night: { backgroundColor: "rgba(255,255,255,0.06)", borderColor: theme.colors.nightLine },
  nightSelected: { backgroundColor: theme.colors.gold, borderColor: theme.colors.gold },
  textCol: { flex: 1 },
  label: { fontFamily: theme.fonts.bodySemi, fontSize: 16, lineHeight: 21 },
  sub: { fontFamily: theme.fonts.body, fontSize: 13, lineHeight: 18, marginTop: 2 },
  pillText: { fontFamily: theme.fonts.bodyMedium, fontSize: 15 },
  emoji: { fontSize: 24 },
  emojiSmall: { fontSize: 16 },
});
