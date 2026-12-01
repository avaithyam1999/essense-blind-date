import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { connectionErrorText, friendlyAuthError, isConnectionError } from "@/lib/authErrors";
import { Link, router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { theme } from "@/lib/theme";
import { BRAND } from "@/lib/brand";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleSignIn() {
    if (!email.trim() || !password) {
      setErrorText("Enter your email and password.");
      return;
    }
    setErrorText(null);
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setErrorText(isConnectionError(error.message) ? connectionErrorText(error.message) : friendlyAuthError(error.message));
        return;
      }
      router.replace("/");
    } catch (e) {
      setErrorText(connectionErrorText(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Text style={styles.eyebrow}>{BRAND.name}</Text>
      <Text style={styles.title}>Welcome back</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor={theme.colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor={theme.colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {errorText && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {errorText}
        </Text>
      )}

      <Pressable style={[styles.button, submitting && styles.buttonDisabled]} onPress={handleSignIn} disabled={submitting}>
        <Text style={styles.buttonText}>{submitting ? "Signing in..." : "Sign in"}</Text>
      </Pressable>

      <Link href="/(auth)/sign-up" style={styles.link}>
        New here? Create an account
      </Link>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg, padding: 24, justifyContent: "center" },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: theme.colors.accent,
    fontWeight: "600",
    marginBottom: 8,
  },
  title: { fontSize: 28, color: theme.colors.textPrimary, marginBottom: 28 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.control,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginBottom: 12,
  },
  button: {
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.pill,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  error: { color: theme.colors.danger, fontSize: 14, marginTop: 4, marginBottom: 4 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  link: { textAlign: "center", color: theme.colors.accent, marginTop: 20, fontSize: 13 },
});
