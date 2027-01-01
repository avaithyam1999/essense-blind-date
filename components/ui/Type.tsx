import type { PropsWithChildren } from "react";
import { Text, type StyleProp, type TextProps, type TextStyle, StyleSheet } from "react-native";
import { theme } from "@/lib/theme";

type Tone = "ink" | "soft" | "muted" | "accent" | "gold" | "night" | "nightSoft" | "nightMuted";

const TONES: Record<Tone, string> = {
  ink: theme.colors.textPrimary,
  soft: theme.colors.textSecondary,
  muted: theme.colors.textMuted,
  accent: theme.colors.accent,
  gold: theme.colors.gold,
  night: theme.colors.onNight,
  nightSoft: theme.colors.onNightSoft,
  nightMuted: theme.colors.onNightMuted,
};

type Props = PropsWithChildren<Omit<TextProps, "style"> & { tone?: Tone; center?: boolean; style?: StyleProp<TextStyle> }>;

// Text grows with the phone's text-size setting. Big display type gets a lower
// ceiling so headlines don't break layouts; body text can grow the most.
function make(base: TextStyle, defaultTone: Tone, maxScale = 1.6) {
  return function T({ tone = defaultTone, center, style, children, ...rest }: Props) {
    return (
      <Text maxFontSizeMultiplier={maxScale} {...rest} style={[base, { color: TONES[tone] }, center && styles.center, style]}>
        {children}
      </Text>
    );
  };
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
});

// The big, warm serif voice.
export const Display = make({ fontFamily: theme.fonts.display, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 }, "ink", 1.25);
export const Title = make({ fontFamily: theme.fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 }, "ink", 1.35);
export const Heading = make({ fontFamily: theme.fonts.displayMedium, fontSize: 21, lineHeight: 28, letterSpacing: -0.2 }, "ink", 1.45);
// Italic serif accent, for emphasis inside a line.
export const Em = make({ fontFamily: theme.fonts.displayItalic }, "accent");
export const Body = make({ fontFamily: theme.fonts.body, fontSize: 16, lineHeight: 24 }, "soft", 1.8);
export const Small = make({ fontFamily: theme.fonts.body, fontSize: 13, lineHeight: 19 }, "muted", 2);
export const Label = make({ fontFamily: theme.fonts.bodySemi, fontSize: 15, lineHeight: 20 }, "ink");
export const Eyebrow = make(
  { fontFamily: theme.fonts.bodySemi, fontSize: 11, lineHeight: 14, letterSpacing: 1.8, textTransform: "uppercase" },
  "accent",
  1.4
);

// Renders *asterisk spans* as the italic accent. Used for narrator lines.
export function Rich({ text, base, em }: { text: string; base: StyleProp<TextStyle>; em?: StyleProp<TextStyle> }) {
  const parts = text.split("*");
  return (
    <Text style={base}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={[{ fontFamily: theme.fonts.displayItalic, color: theme.colors.accent }, em]}>
            {p}
          </Text>
        ) : (
          p
        )
      )}
    </Text>
  );
}
