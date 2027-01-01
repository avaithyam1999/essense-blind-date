import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { friendlyAuthError } from "@/lib/authErrors";
import { Body, Button, Eyebrow, FadeIn, Field, Screen, Small, Title } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { theme } from "@/lib/theme";

// Where the "reset your password" email lands (on the web). Reads the
// one-time tokens from the link, then lets the person pick a new password.
export default function ResetPassword() {
  const [ready, setReady] = useState<"checking" | "ok" | "bad">("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return setReady("bad");
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) return setReady("bad");
    supabase.auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      window.history.replaceState(null, "", window.location.pathname);
      setReady(error ? "bad" : "ok");
    });
  }, []);

  async function save() {
    if (password.length < 8) return setMessage({ kind: "error", text: "Pick a password with at least 8 characters." });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMessage({ kind: "error", text: friendlyAuthError(error.message) });
    setMessage({ kind: "info", text: "Your password is updated. You can sign in with it in the app now." });
  }

  return (
    <Screen keyboard scroll contentStyle={styles.content}>
      <FadeIn>
        <Eyebrow>{BRAND.name}</Eyebrow>
        <Title style={styles.title}>Pick a new password</Title>
      </FadeIn>
      {ready === "checking" && <Body>One moment…</Body>}
      {ready === "bad" && (
        <Body>This link has expired or was already used. In the app, tap “Forgot password?” on the sign-in screen to get a new one.</Body>
      )}
      {ready === "ok" && (
        <View style={styles.form}>
          <Field label="New password" placeholder="At least 8 characters" secureTextEntry textContentType="newPassword" autoComplete="new-password" value={password} onChangeText={setPassword} />
          {message && (
            <Small style={{ color: message.kind === "error" ? theme.colors.danger : theme.colors.success }} accessibilityLiveRegion="polite">
              {message.text}
            </Small>
          )}
          <Button label="Save password" loading={busy} onPress={save} />
          <Button label="Go to Essense" variant="ghost" onPress={() => router.replace("/")} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 40, maxWidth: 560, width: "100%", alignSelf: "center" },
  title: { marginTop: 6, marginBottom: 16 },
  form: { gap: 14 },
});
