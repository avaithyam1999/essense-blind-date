import { forwardRef, useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { theme } from "@/lib/theme";

interface Props extends TextInputProps {
  label?: string;
  night?: boolean;
  big?: boolean;
}

// Text input with a label and a focus ring.
export const Field = forwardRef<TextInput, Props>(function Field({ label, night, big, style, ...rest }, ref) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <Text maxFontSizeMultiplier={1.6} style={[styles.label, night && { color: theme.colors.onNightSoft }]}>{label}</Text> : null}
      <TextInput
        ref={ref}
        maxFontSizeMultiplier={1.5}
        placeholderTextColor={night ? theme.colors.onNightMuted : theme.colors.textMuted}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          big && styles.big,
          night ? styles.night : styles.day,
          focused && (night ? styles.nightFocus : styles.dayFocus),
          style,
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontFamily: theme.fonts.bodyMedium, fontSize: 13, color: theme.colors.textSecondary, marginLeft: 4 },
  input: {
    borderRadius: theme.radius.control,
    borderWidth: 1.5,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontFamily: theme.fonts.body,
    fontSize: 16,
  },
  big: { fontFamily: theme.fonts.displayMedium, fontSize: 26, paddingVertical: 18 },
  day: { backgroundColor: "#FFFFFF", borderColor: theme.colors.border, color: theme.colors.textPrimary },
  dayFocus: { borderColor: theme.colors.accent },
  night: { backgroundColor: "rgba(255,255,255,0.06)", borderColor: theme.colors.nightLine, color: theme.colors.onNight },
  nightFocus: { borderColor: theme.colors.gold },
});
