// Essense design tokens.
//
// Two moods share one palette:
//   day    warm cream paper, ink text, plum accents (questions, settings)
//   night  deep plum with candlelight gold (welcome, reveals, the date card)
//
// Type: Fraunces (a soft, high-contrast serif) carries the voice of the app.
// Inter carries everything functional. Both are loaded in app/_layout.tsx
// before the first screen shows.
import { Platform } from "react-native";

export const palette = {
  cream: "#FBF6EF",
  paper: "#FFFFFF",
  sand: "#F3EBE1",
  line: "#E8DED2",
  ink: "#1E1420",
  inkSoft: "#5E5060",
  inkMuted: "#776970", // 4.8:1 on cream, passes WCAG AA for small text
  plum: "#5B2A45",
  plumBright: "#7A3A5E",
  plumDeep: "#2A1424",
  plumNight: "#170A14",
  blush: "#F3E3EA",
  gold: "#D9A35B",
  goldSoft: "#F6E7CF",
  danger: "#B33A3A",
  success: "#3F7D5C",
};

export const theme = {
  colors: {
    bg: palette.cream,
    cardBg: palette.paper,
    surface: palette.sand,
    textPrimary: palette.ink,
    textSecondary: palette.inkSoft,
    textMuted: palette.inkMuted,
    accent: palette.plum,
    accentBright: palette.plumBright,
    accentTint: palette.blush,
    gold: palette.gold,
    goldSoft: palette.goldSoft,
    border: palette.line,
    night: palette.plumDeep,
    nightDeep: palette.plumNight,
    onNight: "#F7EDE6",
    onNightSoft: "rgba(247,237,230,0.72)",
    onNightMuted: "rgba(247,237,230,0.6)", // about 5:1 on the night cards
    nightLine: "rgba(247,237,230,0.14)",
    pass: "#B9AFA2",
    like: palette.plum,
    danger: palette.danger,
    success: palette.success,
  },
  radius: {
    card: 24,
    control: 16,
    pill: 999,
  },
  fonts: {
    display: "Fraunces_600SemiBold",
    displayMedium: "Fraunces_500Medium",
    displayItalic: "Fraunces_400Regular_Italic",
    displayLight: "Fraunces_400Regular",
    body: "Inter_400Regular",
    bodyMedium: "Inter_500Medium",
    bodySemi: "Inter_600SemiBold",
    bodyBold: "Inter_700Bold",
    // Kept for older code paths.
    serif: "Fraunces_400Regular",
    mono: Platform.select({ ios: "Menlo", android: "monospace", default: "Menlo, monospace" }) as string,
  },
  shadow: {
    card: Platform.select({
      web: { boxShadow: "0 12px 32px rgba(42,20,36,0.09)" },
      default: {
        shadowColor: "#2A1424",
        shadowOpacity: 0.09,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 4,
      },
    }) as object,
  },
  spacing: (n: number) => n * 4,
  motion: { fast: 180, base: 320, slow: 560 },
};
