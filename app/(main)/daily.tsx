import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import { scaleLabel } from "@/lib/scaleLabel";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import {
  answerQuestion,
  fetchTodaysSet,
  markQueueStale,
  remaining,
  type AnswerPayload,
  type DailyQuestion,
  type DailySet,
} from "@/lib/dailySet";
import { Body, Button, Choice, Display, Duel, Eyebrow, FadeIn, Field, Rich, Screen, Segments, Small, Title } from "@/components/ui";

type Stage = "loading" | "error" | "asking" | "saving" | "reply" | "finished";

async function goToSignIn() {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // already signed out
  }
  router.replace("/(auth)/sign-in");
}

function kickerFor(q: DailyQuestion): string {
  if (q.format === "tap") return q.options && q.options.length === 2 ? "This or that" : "Quick pick";
  if (q.format === "slider") return "Vibe check";
  return q.suggest_voice ? "Tell me a story" : "In your words";
}

// Today's 10 questions, one per screen. Open questions can be typed or
// spoken with the keyboard's own dictation (on iPhone it runs on the device,
// so no audio ever reaches us).
export default function Daily() {
  const [set, setSet] = useState<DailySet | null>(null);
  const [progress, setProgress] = useState("");
  const [stage, setStage] = useState<Stage>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStage("loading");
    setLoadError(null);
    fetchTodaysSet().then((result) => {
      if (cancelled) return;
      if (result.status === "unauthenticated") return void goToSignIn();
      if (result.status === "unavailable") {
        setLoadError("We can't reach today's questions right now.");
        return setStage("error");
      }
      if (result.status === "error") {
        // The server's wording is for us, not for people. Log it, show ours.
        console.warn("daily-set:", result.message);
        setLoadError("Today's questions didn't come through.");
        return setStage("error");
      }
      setSet(result.set);
      setProgress(result.progress);
      setStage(remaining(result.set).length ? "asking" : "finished");
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const current: DailyQuestion | undefined = set ? remaining(set)[0] : undefined;
  const total = set?.questions.length ?? 10;
  const doneCount = set?.answered.length ?? 0;

  async function submit(payload: AnswerPayload) {
    if (!set || stage === "saving") return;
    setStage("saving");
    setErrorText(null);
    const result = await answerQuestion(set.id, payload);
    if (!result.ok) {
      if (result.reason === "unauthenticated") return void goToSignIn();
      if (result.reason !== "already_answered") {
        setPicked(null);
        setErrorText(result.message);
        return setStage("asking");
      }
    }
    if (!("skipped" in payload)) haptic.success();
    markQueueStale();
    const next: DailySet = { ...set, answered: [...set.answered, payload.index] };
    setSet(next);
    setDraft("");
    if (result.ok && result.progress) setProgress(result.progress);
    const line = result.ok && !("skipped" in payload) ? result.reply : null;
    setReply(line);
    setStage("reply");
    timer.current = setTimeout(() => advance(next), line ? 1500 : 250);
  }

  function advance(from: DailySet | null = set) {
    if (timer.current) clearTimeout(timer.current);
    if (!from) return;
    setReply(null);
    setPicked(null);
    setStage(remaining(from).length ? "asking" : "finished");
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(main)/home"));

  return (
    <Screen mood="night" keyboard scroll contentStyle={styles.content}>
      <View style={styles.head}>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Small tone="nightSoft" style={styles.close}>
            ✕
          </Small>
        </Pressable>
        <Eyebrow tone="gold">
          {stage === "loading" || stage === "error"
            ? "Today's questions"
            : stage === "finished"
              ? "Done for today"
              : `Question ${Math.min(doneCount + (stage === "reply" ? 0 : 1), total)} of ${total}`}
        </Eyebrow>
        <View style={{ width: 20 }} />
      </View>
      <Segments total={total} done={doneCount} night />

      {stage === "loading" && (
        <View style={styles.center}>
          <ActivityIndicator color={theme.colors.gold} />
          <Body tone="nightSoft" center>
            Writing today's questions, just for you…
          </Body>
        </View>
      )}

      {stage === "error" && (
        <View style={styles.center}>
          <Title tone="night" center>
            Hm.
          </Title>
          <Body tone="nightSoft" center>
            {loadError ?? "Something went sideways."} Give it another go in a moment.
          </Body>
          <Button label="Try again" variant="gold" onPress={() => setReloadKey((k) => k + 1)} style={styles.wide} />
          <Button label="Back" variant="ghostNight" onPress={close} style={styles.wide} />
        </View>
      )}

      {stage === "reply" && (
        <Pressable style={styles.center} onPress={() => advance()} accessibilityRole="button" accessibilityLabel="Next question">
          {reply ? (
            <FadeIn>
              <Display tone="night" center style={styles.reply}>
                {reply}
              </Display>
            </FadeIn>
          ) : null}
        </Pressable>
      )}

      {stage === "finished" && <Finished progress={progress} onDone={close} />}

      {(stage === "asking" || stage === "saving") && current && (
        <View style={styles.stage} key={current.index}>
          <FadeIn>
            <Small tone="nightMuted" style={styles.kicker}>
              {kickerFor(current)}
            </Small>
          </FadeIn>
          <FadeIn delay={60}>
            <Rich text={current.text} base={styles.prompt} em={{ color: theme.colors.gold }} />
          </FadeIn>

          {current.format === "tap" && current.options?.length === 2 && (
            <Duel
              a={{ label: current.options[0] }}
              b={{ label: current.options[1] }}
              chosen={picked === null ? null : current.options[picked]}
              disabled={stage === "saving"}
              onPick={(label) => {
                const i = current.options!.indexOf(label);
                setPicked(i);
                void submit({ index: current.index, value: i });
              }}
            />
          )}

          {current.format === "tap" && (current.options?.length ?? 0) !== 2 && (
            <View style={styles.options}>
              {(current.options ?? []).map((label, i) => (
                <FadeIn key={label} delay={120 + i * 70}>
                  <Choice
                    night
                    label={label}
                    selected={picked === i}
                    onPress={() => {
                      if (stage === "saving") return;
                      setPicked(i);
                      void submit({ index: current.index, value: i });
                    }}
                  />
                </FadeIn>
              ))}
            </View>
          )}

          {current.format === "slider" && current.slider_labels && (
            <FadeIn delay={120} style={styles.scale}>
              <View style={styles.poles}>
                <Small tone="nightSoft" style={styles.pole}>
                  {current.slider_labels[0]}
                </Small>
                <Small tone="nightSoft" style={[styles.pole, { textAlign: "right" }]}>
                  {current.slider_labels[1]}
                </Small>
              </View>
              <View style={styles.stops}>
                <View style={styles.stopLine} />
                {[1, 2, 3, 4, 5].map((n) => {
                  const size = 26 + Math.abs(n - 3) * 8;
                  const on = picked === n;
                  return (
                    <Pressable
                      key={n}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={scaleLabel(n, current.slider_labels?.[0] ?? "", current.slider_labels?.[1] ?? "")}
                      accessibilityState={{ selected: on }}
                      disabled={stage === "saving"}
                      onPress={() => {
                        haptic.tap();
                        setPicked(n);
                        void submit({ index: current.index, value: n });
                      }}
                      style={[styles.stop, { width: size, height: size, borderRadius: size / 2 }, on && styles.stopOn]}
                    />
                  );
                })}
              </View>
            </FadeIn>
          )}

          {current.format === "open" && (
            <FadeIn delay={120} style={styles.write}>
              <Field
                night
                multiline
                placeholder="Your words…"
                value={draft}
                onChangeText={setDraft}
                editable={stage !== "saving"}
                style={styles.textArea}
                autoFocus={Platform.OS !== "web"}
              />
              <Small tone="nightMuted">
                {current.suggest_voice ? "This one's good out loud. Tap the mic on your keyboard." : "A sentence or two is plenty."}
              </Small>
            </FadeIn>
          )}

          {errorText ? (
            <Small style={styles.error} accessibilityLiveRegion="polite">
              {errorText}
            </Small>
          ) : null}

          <View style={styles.bottom}>
            <Button label="Skip" variant="ghostNight" small disabled={stage === "saving"} onPress={() => submit({ index: current.index, skipped: true })} />
            {current.format === "open" ? (
              <Button
                label="Next"
                variant="gold"
                disabled={!draft.trim()}
                loading={stage === "saving"}
                onPress={() => submit({ index: current.index, text: draft.trim() })}
                style={styles.next}
              />
            ) : null}
          </View>
        </View>
      )}
    </Screen>
  );
}

function Finished({ progress, onDone }: { progress: string; onDone: () => void }) {
  useEffect(() => {
    haptic.success();
  }, []);
  return (
    <View style={styles.center}>
      <FadeIn>
        <Display tone="gold" center style={styles.big}>
          ✦
        </Display>
      </FadeIn>
      <FadeIn delay={150}>
        <Title tone="night" center>
          That's all ten.
        </Title>
      </FadeIn>
      {progress ? (
        <FadeIn delay={300}>
          <Body tone="nightSoft" center style={styles.progress}>
            {progress}
          </Body>
        </FadeIn>
      ) : null}
      <FadeIn delay={450}>
        <Small tone="nightMuted" center>
          New questions tomorrow. See you then.
        </Small>
      </FadeIn>
      <FadeIn delay={600} style={styles.wide}>
        <Button label="Back to today" variant="gold" onPress={onDone} />
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 4, paddingBottom: 20 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  close: { fontSize: 18, lineHeight: 22 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingVertical: 40 },
  wide: { alignSelf: "stretch" },
  reply: { fontFamily: theme.fonts.displayItalic, fontSize: 28, lineHeight: 36, paddingHorizontal: 8, color: theme.colors.gold },
  stage: { flex: 1, paddingTop: 32 },
  kicker: { fontFamily: theme.fonts.bodySemi, letterSpacing: 1.4, textTransform: "uppercase", fontSize: 11, marginBottom: 12 },
  prompt: { fontFamily: theme.fonts.displayMedium, fontSize: 28, lineHeight: 36, color: theme.colors.onNight, letterSpacing: -0.3 },
  options: { marginTop: 28, gap: 10 },
  scale: { marginTop: 48 },
  poles: { flexDirection: "row", justifyContent: "space-between", gap: 16, marginBottom: 20 },
  pole: { flex: 1 },
  stops: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 50 },
  stopLine: { position: "absolute", left: 20, right: 20, height: 2, backgroundColor: theme.colors.nightLine },
  stop: { backgroundColor: theme.colors.night, borderWidth: 2, borderColor: theme.colors.onNightMuted },
  stopOn: { backgroundColor: theme.colors.gold, borderColor: theme.colors.gold },
  write: { marginTop: 24, gap: 10 },
  textArea: { minHeight: 150, textAlignVertical: "top", fontSize: 17, lineHeight: 25 },
  error: { color: "#F2B8B0", marginTop: 14 },
  bottom: { marginTop: "auto", paddingTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  next: { flex: 1, maxWidth: 220 },
  big: { fontSize: 56, lineHeight: 64 },
  progress: { maxWidth: 320 },
});
