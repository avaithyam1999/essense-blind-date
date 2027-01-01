import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { BRAND } from "@/lib/brand";
import { theme } from "@/lib/theme";
import { Body, Button, Display, Em, Eyebrow, FadeIn, Screen, Small } from "@/components/ui";

const STEPS = [
  { n: "01", text: "Answer a few good questions a day." },
  { n: "02", text: "We find one person worth meeting." },
  { n: "03", text: "Names are revealed minutes before you meet." },
];

// First screen a signed-out user sees: the pitch, in the night mood.
export default function Welcome() {
  return (
    <Screen mood="night">
      <View style={styles.top}>
        <FadeIn delay={100}>
          <Eyebrow tone="gold">{BRAND.city} · 21+</Eyebrow>
        </FadeIn>
      </View>

      <View style={styles.hero}>
        <FadeIn delay={250}>
          <Candle />
        </FadeIn>
        <FadeIn delay={450}>
          <Display tone="night" style={styles.wordmark}>
            {BRAND.name}
          </Display>
        </FadeIn>
        <FadeIn delay={650}>
          <Display tone="night" style={styles.tagline}>
            Blind dates, matched on <Em style={styles.em}>who you are.</Em>
          </Display>
        </FadeIn>
        <View style={styles.steps}>
          {STEPS.map((s, i) => (
            <FadeIn key={s.n} delay={900 + i * 160} style={styles.stepRow}>
              <Small tone="gold" style={styles.stepNum}>
                {s.n}
              </Small>
              <Body tone="nightSoft" style={styles.stepText}>
                {s.text}
              </Body>
            </FadeIn>
          ))}
        </View>
      </View>

      <FadeIn delay={1400} style={styles.actions}>
        <Button label="Get started" variant="gold" onPress={() => router.push("/(auth)/sign-up")} />
        <Button label="I already have an account" variant="ghostNight" onPress={() => router.push("/(auth)/sign-in")} style={styles.ghost} />
        <Small tone="nightMuted" center>
          No swiping. No photos. No wasted time.
        </Small>
      </FadeIn>
    </Screen>
  );
}

// A small breathing flame: the brand mark.
function Candle() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={styles.candleWrap}>
      <Animated.View
        style={[
          styles.halo,
          { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.7] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) }] },
        ]}
      />
      <Animated.View style={{ transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }] }}>
        <View style={styles.flame} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: 8 },
  hero: { flex: 1, justifyContent: "center" },
  candleWrap: { width: 56, height: 56, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  halo: { position: "absolute", width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(217,163,91,0.35)" },
  flame: {
    width: 20,
    height: 20,
    backgroundColor: theme.colors.gold,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderTopRightRadius: 2,
    transform: [{ rotate: "-45deg" }],
    marginTop: 6,
  },
  wordmark: { fontSize: 52, lineHeight: 58, letterSpacing: -1.5, marginBottom: 14 },
  tagline: { fontSize: 30, lineHeight: 38, fontFamily: theme.fonts.displayLight, letterSpacing: -0.4 },
  em: { color: theme.colors.gold },
  steps: { marginTop: 36, gap: 14 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepNum: { fontFamily: theme.fonts.bodySemi, letterSpacing: 1 },
  stepText: { flex: 1, fontSize: 15 },
  actions: { gap: 10, paddingBottom: 8 },
  ghost: { marginTop: -2 },
});
