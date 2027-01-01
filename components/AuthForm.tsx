import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Link, router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { explainAuthFailure, friendlyAuthError } from "@/lib/authErrors";
import { configProblemText, SERVER } from "@/lib/config";
import { theme } from "@/lib/theme";
import { Body, Button, Em, Eyebrow, FadeIn, Field, Screen, Small, Title } from "@/components/ui";
import { BRAND } from "@/lib/brand";

type Mode = "sign-in" | "sign-up";
type Message = { kind: "error" | "info"; text: string } | null;

// Sign in and sign up share one screen design.
export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<Message>(() => {
    const setup = configProblemText(SERVER.problem);
    return setup ? { kind: "error", text: setup } : null;
  });

  const isSignUp = mode === "sign-up";

  async function submit() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !password) return setMessage({ kind: "error", text: "Enter your email and a password." });
    if (isSignUp && password.length < 8) return setMessage({ kind: "error", text: "Pick a password with at least 8 characters." });
    setMessage(null);
    setSubmitting(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmed,
          password,
          options: {
            emailRedirectTo: Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (error) return setMessage({ kind: "error", text: await explainAuthFailure(error.message) });
        if (data.user && data.user.identities?.length === 0) {
          return setMessage({ kind: "error", text: "That email is already registered. Sign in instead, or reset your password." });
        }
        if (!data.session) {
          return setMessage({ kind: "info", text: `Check your inbox. We sent a link to ${trimmed}. Open it, then come back and sign in.` });
        }
        router.replace("/(onboarding)/basic-info");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: trimmed, password });
        if (error) return setMessage({ kind: "error", text: await explainAuthFailure(error.message) });
        router.replace("/");
      }
    } catch (e) {
      setMessage({ kind: "error", text: await explainAuthFailure(e) });
    } finally {
      setSubmitting(false);
    }
  }

  async function resetPassword() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return setMessage({ kind: "error", text: "Type your email above first, then tap “Forgot password?” again." });
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : BRAND.webUrl}/reset-password`,
      });
      if (error) setMessage({ kind: "error", text: friendlyAuthError(error.message) });
      else setMessage({ kind: "info", text: `If ${trimmed} has an account, a reset link is on its way.` });
    } catch (e) {
      setMessage({ kind: "error", text: await explainAuthFailure(e) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen keyboard scroll contentStyle={styles.content}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/(auth)/welcome"))} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
        <Small tone="accent" style={styles.back}>
          ← Back
        </Small>
      </Pressable>

      <View style={styles.head}>
        <FadeIn>
          <Eyebrow>{BRAND.name}</Eyebrow>
        </FadeIn>
        <FadeIn delay={80}>
          <Title style={styles.title}>
            {isSignUp ? (
              <>
                Let’s get you <Em>a date.</Em>
              </>
            ) : (
              <>
                Welcome <Em>back.</Em>
              </>
            )}
          </Title>
        </FadeIn>
        <FadeIn delay={160}>
          <Body>
            {isSignUp
              ? "Start with an email. Nobody sees it, ever."
              : "Your questions are waiting, and so might someone else."}
          </Body>
        </FadeIn>
      </View>

      <FadeIn delay={240} style={styles.form}>
        <Field
          label="Email"
          placeholder="you@example.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
          returnKeyType="next"
        />
        <Field
          label="Password"
          placeholder={isSignUp ? "At least 8 characters" : "Your password"}
          secureTextEntry
          textContentType={isSignUp ? "newPassword" : "password"}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          value={password}
          onChangeText={setPassword}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {!isSignUp && (
          <Pressable onPress={resetPassword} hitSlop={8} style={styles.forgot} accessibilityRole="button">
            <Small tone="accent">Forgot password?</Small>
          </Pressable>
        )}

        {message && (
          <View style={[styles.message, message.kind === "error" ? styles.error : styles.info]} accessibilityLiveRegion="polite">
            <Small style={{ color: message.kind === "error" ? theme.colors.danger : theme.colors.textPrimary }}>{message.text}</Small>
          </View>
        )}
      </FadeIn>

      <View style={styles.footer}>
        <Button label={isSignUp ? "Create account" : "Sign in"} onPress={submit} loading={submitting} />
        {isSignUp && (
          <Small center style={styles.legal}>
            By creating an account you agree to our{" "}
            <Link href="/terms" style={styles.link}>
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" style={styles.link}>
              Privacy Policy
            </Link>
            , and confirm you’re 21 or older.
          </Small>
        )}
        <Link href={isSignUp ? "/(auth)/sign-in" : "/(auth)/sign-up"} replace style={styles.switch}>
          {isSignUp ? "Already have an account? Sign in" : "New here? Create an account"}
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8 },
  back: { fontFamily: theme.fonts.bodySemi, paddingVertical: 8 },
  head: { marginTop: 28, gap: 10 },
  title: { fontSize: 34, lineHeight: 40 },
  form: { marginTop: 32, gap: 16 },
  forgot: { alignSelf: "flex-end", marginTop: -6 },
  message: { borderRadius: theme.radius.control, padding: 14 },
  error: { backgroundColor: "#F8E6E4" },
  info: { backgroundColor: theme.colors.goldSoft },
  footer: { marginTop: "auto", paddingTop: 28, gap: 14 },
  legal: { paddingHorizontal: 12 },
  link: { color: theme.colors.accent, fontFamily: theme.fonts.bodySemi },
  switch: { textAlign: "center", color: theme.colors.accent, fontFamily: theme.fonts.bodySemi, fontSize: 14, paddingVertical: 6 },
});
