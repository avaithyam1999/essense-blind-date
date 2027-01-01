import { useCallback, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/lib/theme";
import { BRAND } from "@/lib/brand";
import { notify } from "@/lib/notify";
import { fetchHome, formatWhen, reportDate, type DateView } from "@/lib/home";
import { Body, Button, Card, Choice, Eyebrow, FadeIn, Field, Heading, Label, Small, Title } from "@/components/ui";

const TIPS = [
  "Every Essense date is at a public place. Stay there for the first date.",
  "Get yourself there and home. Don't accept a ride from your date the first time.",
  "Tell a friend where you'll be. The button below does it in one tap.",
  "Watch your drink, and leave whenever you want. You never owe anyone more time.",
];

const REPORT_REASONS = [
  "They didn't show up",
  "They made me feel unsafe",
  "Harassment or inappropriate behavior",
  "They weren't who they said",
  "Something else",
];

export default function Safety() {
  const [date, setDate] = useState<DateView | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchHome().then((r) => setDate(r.ok ? r.data.date : null));
    }, [])
  );

  const active = date && date.phase !== "proposed" && date.phase !== "closed" ? date : null;

  async function callEmergency() {
    const url = Platform.OS === "web" ? "tel:911" : "tel:911";
    Linking.openURL(url).catch(() => notify("Call 911", "Your device couldn't start the call. Dial 911 directly."));
  }

  async function shareWithFriend() {
    const lines = [
      `I'm on a first date through ${BRAND.name}.`,
      active ? `When: ${formatWhen(active.starts_at)}` : null,
      active?.venue ? `Where: ${active.venue.name}, ${active.venue.address}` : null,
      active?.their_name ? `Their first name: ${active.their_name}` : null,
      "If you don't hear from me by the end of the night, check in on me.",
    ].filter(Boolean);
    try {
      await Share.share({ message: lines.join("\n") });
    } catch {
      // person closed the share sheet
    }
  }

  async function sendReport() {
    if (!active || !reason) return;
    setBusy(true);
    const r = await reportDate(active.id, reason, details.trim() || undefined);
    setBusy(false);
    if (!r.ok) return notify("Couldn't send the report", `${r.message}\n\nYou can also email ${BRAND.supportEmail}.`);
    setReporting(false);
    notify("Thank you for telling us", "We'll look into it. You won't be matched with this person again.");
    router.replace("/(main)/home");
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={["top"]} style={styles.root}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/(main)/home"))} hitSlop={12} accessibilityRole="button">
            <Small tone="accent" style={styles.back}>
              ← Back
            </Small>
          </Pressable>
          <FadeIn>
            <Eyebrow>Safety center</Eyebrow>
            <Title style={styles.title}>Your safety comes first.</Title>
          </FadeIn>

          <FadeIn delay={80}>
            <Card style={styles.emergency}>
              <Heading>In danger right now?</Heading>
              <Body>Call 911. Then tell us what happened when you're safe.</Body>
              <Button label="Call 911" variant="danger" onPress={callEmergency} style={{ marginTop: 14 }} />
            </Card>
          </FadeIn>

          <FadeIn delay={140}>
            <Card style={styles.card}>
              <Heading>Send my date to a friend</Heading>
              <Body>{active ? "Shares the time and place, and their first name once it's revealed." : "Once you have a date, this shares the time and place with someone you trust."}</Body>
              <Button label="Share with a friend" variant="secondary" onPress={shareWithFriend} style={{ marginTop: 14 }} />
            </Card>
          </FadeIn>

          {active ? (
            <FadeIn delay={200}>
              <Card style={styles.card}>
                <Heading>Something wrong with your date?</Heading>
                {reporting ? (
                  <View style={styles.list}>
                    {REPORT_REASONS.map((r) => (
                      <Choice key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
                    ))}
                    <Field placeholder="Anything else we should know? (optional)" value={details} onChangeText={setDetails} multiline style={{ minHeight: 90 }} />
                    <Button label="Send report" variant="danger" disabled={!reason} loading={busy} onPress={sendReport} />
                    <Button label="Cancel" variant="ghost" onPress={() => setReporting(false)} />
                  </View>
                ) : (
                  <>
                    <Body>Reporting cancels the date and makes sure you're never matched with this person again.</Body>
                    <Button label="Report this date" variant="secondary" onPress={() => setReporting(true)} style={{ marginTop: 14 }} />
                  </>
                )}
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn delay={260} style={styles.tips}>
            <Label>First-date basics</Label>
            {TIPS.map((t) => (
              <View key={t} style={styles.tip}>
                <Ionicons name="checkmark-circle" size={18} color={theme.colors.accent} style={{ marginTop: 2 }} />
                <Body style={{ flex: 1 }}>{t}</Body>
              </View>
            ))}
          </FadeIn>

          <Small center style={styles.foot}>
            Need us? {BRAND.supportEmail}
          </Small>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  back: { fontFamily: theme.fonts.bodySemi, paddingVertical: 8 },
  title: { fontSize: 32, lineHeight: 38, marginTop: 6 },
  emergency: { marginTop: 20, backgroundColor: "#FBEDEA", gap: 6 },
  card: { marginTop: 14, gap: 6 },
  list: { marginTop: 12, gap: 8 },
  tips: { marginTop: 26, gap: 12 },
  tip: { flexDirection: "row", gap: 10 },
  foot: { marginTop: 28 },
});
