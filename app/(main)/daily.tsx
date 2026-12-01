import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { theme } from "@/lib/theme";
import { BRAND } from "@/lib/brand";
import {
  answerQuestion,
  fetchTodaysSet,
  markQueueStale,
  remaining,
  type AnswerPayload,
  type DailyQuestion,
  type DailySet,
} from "@/lib/dailySet";

type Stage = "loading" | "error" | "asking" | "saving" | "reply" | "finished";

async function goToSignIn() {
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // already signed out
  }
  router.replace("/(auth)/sign-in");
}

// Today's 10 questions, one at a time. Open questions can be typed or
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
  const [reloadKey, setReloadKey] = useState(0);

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
        setLoadError(result.message);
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
        setErrorText(result.message);
        return setStage("asking");
      }
    }
    markQueueStale();
    const next: DailySet = { ...set, answered: [...set.answered, payload.index] };
    setSet(next);
    setDraft("");
    if (result.ok && result.progress) setProgress(result.progress);
    setReply(result.ok ? result.reply : null);
    setStage("reply");
  }

  function advance() {
    if (!set) return;
    setReply(null);
    setStage(remaining(set).length ? "asking" : "finished");
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.head}>
        <Text style={styles.wordmark}>{BRAND.name}</Text>
        <Text style={styles.eyebrow}>
          {stage === "asking" || stage === "saving" || stage === "reply"
            ? `question ${Math.min(doneCount + (stage === "reply" ? 0 : 1), total)} of ${total}`
            : "today's questions"}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(doneCount / total) * 100}%` }]} />
      </View>

      {stage === "loading" && (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.colors.accent} />
          <Text style={styles.muted}>Picking today's questions for you...</Text>
        </View>
      )}

      {stage === "error" && (
        <View style={styles.centered}>
          <Text style={styles.mm}>{loadError ?? "Something went sideways."} Let&rsquo;s try that again.</Text>
          <Pressable style={styles.cta} onPress={() => setReloadKey((k) => k + 1)}>
            <Text style={styles.ctaText}>Try again</Text>
          </Pressable>
          <Pressable onPress={() => router.back()}>
            <Text style={styles.muted}>Back</Text>
          </Pressable>
        </View>
      )}

      {stage === "finished" && (
        <View style={styles.centered}>
          <Text style={styles.mm}>That&rsquo;s all ten for today. Thank you.</Text>
          {progress ? (
            <View style={styles.stat}>
              <Text style={styles.statText}>{progress}</Text>
            </View>
          ) : null}
          <Text style={styles.muted}>New questions tomorrow.</Text>
          <Pressable style={styles.cta} onPress={() => router.back()}>
            <Text style={styles.ctaText}>Done</Text>
          </Pressable>
        </View>
      )}

      {stage === "reply" && (
        <View style={styles.centered}>
          {reply ? <Text style={styles.mm}>{reply}</Text> : null}
          <Pressable style={styles.cta} onPress={advance}>
            <Text style={styles.ctaText}>{set && remaining(set).length ? "Next question" : "Finish"}</Text>
          </Pressable>
        </View>
      )}

      {(stage === "asking" || stage === "saving") && current && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.chat} keyboardShouldPersistTaps="handled">
            <Text style={styles.mm}>{current.text}</Text>

            {current.format === "tap" && (
              <View style={styles.chips}>
                {(current.options ?? []).map((label, i) => (
                  <Pressable
                    key={label}
                    style={styles.chip}
                    disabled={stage === "saving"}
                    onPress={() => submit({ index: current.index, value: i })}
                  >
                    <Text style={styles.chipText}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {current.format === "slider" && current.slider_labels && (
              <View style={styles.scaleBlock}>
                <View style={styles.scaleLabels}>
                  <Text style={[styles.scaleLabelText, { textAlign: "left" }]}>{current.slider_labels[0]}</Text>
                  <Text style={[styles.scaleLabelText, { textAlign: "right" }]}>{current.slider_labels[1]}</Text>
                </View>
                <View style={styles.scaleRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable
                      key={n}
                      style={styles.scaleDot}
                      disabled={stage === "saving"}
                      onPress={() => submit({ index: current.index, value: n })}
                    >
                      <Text style={styles.scaleDotText}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {current.format === "open" && (
              <View style={{ gap: 10 }}>
                <TextInput
                  style={styles.input}
                  multiline
                  placeholder="Type your answer..."
                  placeholderTextColor={theme.colors.textMuted}
                  value={draft}
                  onChangeText={setDraft}
                  editable={stage !== "saving"}
                />
                {current.suggest_voice && (
                  <Text style={styles.muted}>Rather say it out loud? Tap the microphone on your keyboard.</Text>
                )}
                <Pressable
                  style={[styles.cta, !draft.trim() && styles.ctaDisabled]}
                  disabled={!draft.trim() || stage === "saving"}
                  onPress={() => submit({ index: current.index, text: draft.trim() })}
                >
                  <Text style={styles.ctaText}>{stage === "saving" ? "Saving..." : "Send"}</Text>
                </Pressable>
              </View>
            )}

            {errorText && <Text style={styles.error}>{errorText}</Text>}

            <Pressable
              disabled={stage === "saving"}
              onPress={() => submit({ index: current.index, skipped: true })}
              style={styles.skip}
            >
              <Text style={styles.muted}>Skip this one</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  head: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  wordmark: { fontFamily: theme.fonts.serif, fontSize: 17, color: theme.colors.textPrimary },
  eyebrow: {
    fontFamily: theme.fonts.mono,
    fontSize: 10.5,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: theme.colors.textMuted,
  },
  bar: { height: 3, marginHorizontal: 22, backgroundColor: theme.colors.border, borderRadius: 2, overflow: "hidden" },
  barFill: { height: 3, backgroundColor: theme.colors.accent },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 30, gap: 20 },
  muted: { fontSize: 13, color: theme.colors.textMuted },
  chat: { padding: 22, gap: 18 },
  mm: { fontFamily: theme.fonts.serif, fontSize: 20, lineHeight: 29, color: theme.colors.textPrimary },
  chips: { gap: 8, alignItems: "flex-end", marginTop: 6 },
  chip: {
    backgroundColor: theme.colors.cardBg,
    borderWidth: 1.5,
    borderColor: theme.colors.accent,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 16,
    maxWidth: "86%",
  },
  chipText: { color: theme.colors.accent, fontSize: 14, lineHeight: 19 },
  scaleBlock: { marginTop: 10 },
  scaleLabels: { flexDirection: "row", justifyContent: "space-between", gap: 24, marginBottom: 12 },
  scaleLabelText: { fontSize: 12, color: theme.colors.textMuted, flexShrink: 1 },
  scaleRow: { flexDirection: "row", justifyContent: "space-between" },
  scaleDot: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cardBg,
    alignItems: "center",
    justifyContent: "center",
  },
  scaleDotText: { fontSize: 16, color: theme.colors.textPrimary },
  input: {
    minHeight: 120,
    backgroundColor: theme.colors.cardBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.control,
    padding: 14,
    fontSize: 15,
    lineHeight: 21,
    color: theme.colors.textPrimary,
    textAlignVertical: "top",
  },
  stat: {
    backgroundColor: theme.colors.accentTint,
    borderRadius: theme.radius.pill,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  statText: { fontFamily: theme.fonts.mono, fontSize: 12, color: theme.colors.accent, textAlign: "center" },
  error: { color: theme.colors.danger, fontSize: 13 },
  skip: { alignSelf: "center", paddingVertical: 8 },
  cta: {
    alignSelf: "flex-end",
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radius.pill,
    paddingVertical: 13,
    paddingHorizontal: 26,
  },
  ctaDisabled: { opacity: 0.4 },
  ctaText: { color: theme.colors.bg, fontSize: 14.5, fontWeight: "600" },
});
