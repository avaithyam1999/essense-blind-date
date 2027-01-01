import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { theme } from "@/lib/theme";
import { fetchHome, greeting, type HomeData } from "@/lib/home";
import { registerPushToken, syncDateNotes } from "@/lib/pushNotes";
import { enableReminder, markAsked, reminderEnabled, remindersSupported, wasAsked } from "@/lib/reminders";
import { DateCard } from "@/components/DateCard";
import { Body, Button, Card, Em, Eyebrow, FadeIn, Heading, Segments, Small, Title } from "@/components/ui";
import { NightBackdrop } from "@/components/ui/Screen";

// Today: your date (if there is one), today's questions, and how close you
// are to your first date.
export default function Home() {
  const [data, setData] = useState<HomeData | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [askReminder, setAskReminder] = useState(false);

  const load = useCallback(async () => {
    const r = await fetchHome();
    if (r.ok) {
      setData(r.data);
      void syncDateNotes(r.data.date);
      setOffline(false);
    } else if (r.reason === "unauthenticated") {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      router.replace("/(auth)/sign-in");
    } else setOffline(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      void registerPushToken();
      if (remindersSupported)
        Promise.all([wasAsked(), reminderEnabled()]).then(([asked, on]) => setAskReminder(!asked && !on));
    }, [load])
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const today = data?.today;
  const doneToday = today ? today.answered >= today.total : false;
  const days = data?.journey.days ?? 0;
  const needed = data?.journey.needed ?? 5;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={["top"]} style={styles.root}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
          showsVerticalScrollIndicator={false}
        >
          <FadeIn>
            <Small tone="muted">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</Small>
            <Title style={styles.hello}>
              {greeting()}
              {data?.name ? (
                <>
                  , <Em>{data.name}.</Em>
                </>
              ) : (
                "."
              )}
            </Title>
          </FadeIn>

          {data?.paused ? (
            <FadeIn delay={60}>
              <Card style={styles.paused}>
                <Body tone="ink">You're paused. Nobody will be suggested to you until you turn dates back on in You.</Body>
              </Card>
            </FadeIn>
          ) : null}

          {offline ? (
            <FadeIn delay={60}>
              <Card style={styles.paused}>
                <Body tone="ink">We can't reach Essense right now. Check your connection, then try again.</Body>
                <Button label="Try again" small variant="secondary" onPress={refresh} style={styles.retry} />
              </Card>
            </FadeIn>
          ) : null}

          {!data?.date && data?.recent ? (
            <FadeIn delay={80} style={styles.block}>
              <Card style={styles.recent}>
                <Body tone="ink" style={styles.recentText}>
                  {data.recent.outcome === "expired"
                    ? "Your last date didn't get a yes from both sides in time. No hard feelings. We're already looking again."
                    : "Your last date isn't happening after all. That's on timing, not on you, and we're already looking for the next one."}
                </Body>
              </Card>
            </FadeIn>
          ) : null}

          {!data && !offline ? (
            <View style={[styles.block, styles.skeleton]} accessibilityLabel="Loading your day">
              <ActivityIndicator color={theme.colors.gold} />
            </View>
          ) : null}

          {!data ? null : data.date ? (
            <FadeIn delay={100} style={styles.block}>
              <DateCard date={data.date} onChanged={load} />
            </FadeIn>
          ) : (
            <FadeIn delay={100} style={styles.block}>
              <View style={styles.journey}>
                <NightBackdrop />
                <View style={styles.journeyInner}>
                  <Eyebrow tone="gold">Your first date</Eyebrow>
                  <Heading tone="night" style={styles.journeyTitle}>
                    {days >= needed ? "We're looking for the right person." : `Day ${Math.min(days + 1, needed)} of ${needed}`}
                  </Heading>
                  <View style={styles.dots}>
                    {Array.from({ length: needed }).map((_, i) => (
                      <View key={i} style={[styles.dot, i < days && styles.dotOn, i === days && styles.dotNow]} />
                    ))}
                  </View>
                  <Body tone="nightSoft">
                    {data?.journey.message ?? "Every day you answer, we get a clearer picture of who you'd click with."}
                  </Body>
                  <Small tone="nightMuted" style={styles.journeyNote}>
                    After five days of questions, we start looking. When we find someone, they show up right here.
                  </Small>
                </View>
              </View>
            </FadeIn>
          )}

          {data ? (
          <FadeIn delay={180} style={styles.block}>
            <Card>
              <View style={styles.rowBetween}>
                <Eyebrow>Today's questions</Eyebrow>
                {today ? (
                  <Small tone="muted">
                    {Math.min(today.answered, today.total)} of {today.total}
                  </Small>
                ) : null}
              </View>
              <Heading style={styles.qTitle}>
                {doneToday ? "All done for today." : today && today.answered > 0 ? "Pick up where you left off." : "Ten new ones are waiting."}
              </Heading>
              {today ? <Segments total={today.total} done={Math.min(today.answered, today.total)} /> : null}
              <Body style={styles.qBody}>
                {doneToday
                  ? "New questions show up tomorrow. Each set teaches us a little more about who you'd click with."
                  : "A few taps, a couple of real answers. About five minutes."}
              </Body>
              {!doneToday && <Button label={today && today.answered > 0 ? "Keep going" : "Start"} onPress={() => router.push("/(main)/daily")} />}
            </Card>
          </FadeIn>
          ) : null}

          {askReminder && doneToday ? (
            <FadeIn delay={200} style={styles.block}>
              <Card style={styles.remind}>
                <Heading>Want a heads-up?</Heading>
                <Body style={styles.remindBody}>
                  We'll tell you the moment we find someone, and nudge you at 7 PM when new questions are ready. That's it.
                </Body>
                <View style={styles.remindRow}>
                  <Button
                    label="Turn on"
                    small
                    onPress={async () => {
                      await enableReminder();
                      setAskReminder(false);
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="No thanks"
                    variant="ghost"
                    small
                    onPress={() => {
                      void markAsked();
                      setAskReminder(false);
                    }}
                  />
                </View>
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn delay={240} style={styles.block}>
            <Pressable style={styles.safetyRow} onPress={() => router.push("/(main)/safety")} accessibilityRole="button">
              <Ionicons name="shield-checkmark-outline" size={22} color={theme.colors.accent} />
              <View style={{ flex: 1 }}>
                <Body tone="ink" style={styles.safetyTitle}>
                  Safety center
                </Body>
                <Small>Check-ins, sharing your date with a friend, and getting help.</Small>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </Pressable>
          </FadeIn>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 20, paddingBottom: 40 },
  hello: { marginTop: 4, fontSize: 32, lineHeight: 38 },
  block: { marginTop: 18 },
  paused: { marginTop: 18, backgroundColor: theme.colors.goldSoft },
  journey: { borderRadius: 28, overflow: "hidden", backgroundColor: theme.colors.nightDeep },
  journeyInner: { padding: 24, gap: 12 },
  journeyTitle: { fontSize: 26, lineHeight: 32 },
  dots: { flexDirection: "row", gap: 8, marginVertical: 4 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.colors.nightLine },
  dotOn: { backgroundColor: theme.colors.gold },
  dotNow: { backgroundColor: "rgba(217,163,91,0.45)" },
  journeyNote: { marginTop: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  qTitle: { marginTop: 10, marginBottom: 14 },
  qBody: { marginTop: 14, marginBottom: 18 },
  safetyRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: theme.radius.card, borderWidth: 1, borderColor: theme.colors.border },
  safetyTitle: { fontFamily: theme.fonts.bodySemi },
  recent: { backgroundColor: theme.colors.accentTint },
  recentText: { fontFamily: theme.fonts.displayItalic, fontSize: 17, lineHeight: 25 },
  remind: { backgroundColor: theme.colors.goldSoft },
  retry: { marginTop: 12, alignSelf: "flex-start" },
  skeleton: { height: 220, borderRadius: 28, backgroundColor: theme.colors.nightDeep, alignItems: "center", justifyContent: "center" },
  remindBody: { marginTop: 6, marginBottom: 14 },
  remindRow: { flexDirection: "row", gap: 8, alignItems: "center" },
});
