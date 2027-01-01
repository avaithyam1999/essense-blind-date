import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import { FadeIn } from "./FadeIn";
import { Body, Small } from "./Type";

interface Side {
  label: string;
  emoji?: string;
}

// Two big cards with an "or" between them. The picked one pops, the other
// steps back.
export function Duel({ a, b, chosen, onPick, disabled }: { a: Side; b: Side; chosen: string | null; onPick: (label: string) => void; disabled?: boolean }) {
  return (
    <View style={styles.duel}>
      <FadeIn delay={120}>
        <DuelSide side={a} selected={chosen === a.label} dimmed={!!chosen && chosen !== a.label} onPress={() => !disabled && onPick(a.label)} />
      </FadeIn>
      <FadeIn delay={200} style={styles.orWrap}>
        <View style={styles.orLine} />
        <Small tone="gold" style={styles.or}>
          or
        </Small>
        <View style={styles.orLine} />
      </FadeIn>
      <FadeIn delay={280}>
        <DuelSide side={b} selected={chosen === b.label} dimmed={!!chosen && chosen !== b.label} onPress={() => !disabled && onPick(b.label)} />
      </FadeIn>
    </View>
  );
}

function DuelSide({ side, selected, dimmed, onPress }: { side: Side; selected: boolean; dimmed: boolean; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (selected) {
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.04, useNativeDriver: true, speed: 30, bounciness: 12 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30 }),
      ]).start();
    }
  }, [selected, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }], opacity: dimmed ? 0.35 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={side.label}
        accessibilityState={{ selected }}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[styles.side, selected && styles.selected]}
      >
        {side.emoji ? <Body style={styles.emoji}>{side.emoji}</Body> : null}
        <Body tone="night" style={[styles.label, selected && { color: theme.colors.nightDeep }, !side.emoji && { textAlign: "center" }]}>
          {side.label}
        </Body>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  duel: { marginTop: 32, gap: 4 },
  side: {
    borderRadius: theme.radius.card,
    paddingVertical: 24,
    paddingHorizontal: 20,
    minHeight: 84,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1.5,
    borderColor: theme.colors.nightLine,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  selected: { backgroundColor: theme.colors.gold, borderColor: theme.colors.gold },
  emoji: { fontSize: 32, lineHeight: 38 },
  label: { flex: 1, fontFamily: theme.fonts.displayMedium, fontSize: 20, lineHeight: 26 },
  orWrap: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 8 },
  orLine: { flex: 1, height: 1, backgroundColor: theme.colors.nightLine },
  or: { fontFamily: theme.fonts.displayItalic, fontSize: 16 },
});
