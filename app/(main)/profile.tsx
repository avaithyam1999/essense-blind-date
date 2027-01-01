import { useCallback, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { theme } from "@/lib/theme";
import { BRAND } from "@/lib/brand";
import { notify } from "@/lib/notify";
import { confirm } from "@/lib/confirm";
import { deleteAccount } from "@/lib/home";
import { disableReminder, enableReminder, reminderEnabled, remindersSupported } from "@/lib/reminders";
import { Body, Card, Em, Eyebrow, FadeIn, Label, Small, Title } from "@/components/ui";

interface Me {
  name: string;
  age: number;
  neighborhood: string | null;
  paused?: boolean;
}

// You: the few settings there are, safety, legal, and leaving.
export default function You() {
  const { session } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reminder, setReminder] = useState(false);

  useFocusEffect(
    useCallback(() => {
      reminderEnabled().then(setReminder);
      if (!session) return;
      supabase
        .from("profiles")
        .select("name, age, neighborhood, paused")
        .eq("id", session.user.id)
        .maybeSingle()
        .then(({ data }) => {
          const row = data as Me | null;
          setMe(row);
          setPaused(Boolean(row?.paused));
        });
    }, [session])
  );

  async function togglePause(next: boolean) {
    if (!session) return;
    setPaused(next);
    const { error } = await supabase.from("profiles").update({ paused: next }).eq("id", session.user.id);
    if (error) {
      setPaused(!next);
      notify("Couldn't change that", error.message);
    }
  }

  async function toggleReminder(next: boolean) {
    setReminder(next);
    if (!next) return disableReminder();
    const ok = await enableReminder();
    if (!ok) {
      setReminder(false);
      notify("Notifications are off", "Turn on notifications for Essense in your phone's Settings, then try again.");
    }
  }

  async function signOut() {
    await supabase.auth.signOut().catch(() => {});
    router.replace("/(auth)/welcome");
  }

  async function removeAccount() {
    const sure = await confirm(
      "Delete your account?",
      "This permanently deletes your account, your answers and any date in progress. It can't be undone.",
      "Delete forever",
      true
    );
    if (!sure) return;
    setBusy(true);
    const r = await deleteAccount();
    setBusy(false);
    if (!r.ok) return notify("Couldn't delete your account", `${r.message}\n\nYou can also email ${BRAND.supportEmail} and we'll delete it for you.`);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    notify("Your account is deleted", "Thanks for giving Essense a try.");
    router.replace("/(auth)/welcome");
  }

  const version = Constants.expoConfig?.version ?? "";

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={["top"]} style={styles.root}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <FadeIn>
            <Eyebrow>You</Eyebrow>
            <Title style={styles.title}>
              {me?.name ? (
                <>
                  {me.name}
                  <Em>{me.age ? `, ${me.age}` : ""}</Em>
                </>
              ) : (
                "You"
              )}
            </Title>
            <Body>
              {me?.neighborhood ? `${me.neighborhood} · ` : ""}
              {BRAND.city}
            </Body>
          </FadeIn>

          <FadeIn delay={80}>
            <Card style={styles.card}>
              <Body tone="ink" style={styles.cardLead}>
                Nobody ever sees a profile of you, and you never see your own. Essense keeps learning from your daily answers, quietly.
              </Body>
            </Card>
          </FadeIn>

          <Section title="Dates">
            <Row icon="pause-circle-outline" label="Pause new dates" sub="Take a break. Your answers stay saved.">
              <Switch value={paused} onValueChange={togglePause} trackColor={{ true: theme.colors.accent, false: theme.colors.border }} />
            </Row>
            {remindersSupported ? (
              <Row icon="notifications-outline" label="Daily reminder" sub="A nudge at 7 PM when new questions are ready.">
                <Switch value={reminder} onValueChange={toggleReminder} trackColor={{ true: theme.colors.accent, false: theme.colors.border }} />
              </Row>
            ) : null}
            <Row icon="shield-checkmark-outline" label="Safety center" onPress={() => router.push("/(main)/safety")} />
          </Section>

          <Section title="Help & legal">
            <Row icon="mail-outline" label="Contact us" sub={BRAND.supportEmail} onPress={() => Linking.openURL(`mailto:${BRAND.supportEmail}`)} />
            <Row icon="document-text-outline" label="Privacy Policy" onPress={() => router.push("/privacy")} />
            <Row icon="reader-outline" label="Terms of Service" onPress={() => router.push("/terms")} />
            <Row icon="people-outline" label="Community guidelines" onPress={() => router.push("/terms")} />
          </Section>

          <Section title="Account">
            <Row icon="log-out-outline" label="Sign out" onPress={signOut} />
            <Row icon="trash-outline" label={busy ? "Deleting…" : "Delete account"} danger onPress={busy ? undefined : removeAccount} />
          </Section>

          <Small center style={styles.version}>
            {BRAND.name} {version}
          </Small>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <FadeIn delay={140} style={styles.section}>
      <Eyebrow tone="muted" style={styles.sectionTitle}>
        {title}
      </Eyebrow>
      <View style={styles.group}>{children}</View>
    </FadeIn>
  );
}

function Row({
  icon,
  label,
  sub,
  onPress,
  danger,
  children,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  sub?: string;
  onPress?: () => void;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  const color = danger ? theme.colors.danger : theme.colors.accent;
  return (
    <Pressable style={styles.row} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined}>
      <Ionicons name={icon} size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Label style={danger ? { color: theme.colors.danger } : undefined}>{label}</Label>
        {sub ? <Small>{sub}</Small> : null}
      </View>
      {children ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 34, lineHeight: 40, marginTop: 6, marginBottom: 2 },
  card: { marginTop: 20, backgroundColor: theme.colors.accentTint },
  cardLead: { fontFamily: theme.fonts.displayItalic, fontSize: 17, lineHeight: 25 },
  section: { marginTop: 28 },
  sectionTitle: { marginBottom: 10, marginLeft: 4 },
  group: { backgroundColor: "#FFFFFF", borderRadius: theme.radius.card, overflow: "hidden", borderWidth: 1, borderColor: theme.colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  version: { marginTop: 28 },
});
