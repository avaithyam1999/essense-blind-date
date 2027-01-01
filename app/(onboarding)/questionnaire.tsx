import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import { notify } from "@/lib/notify";
import {
  AVAILABILITY,
  INTERVIEW,
  QUESTION_STEPS,
  buildQuestionnaire,
  isQuestion,
  stepKey,
  type InterviewAnswer,
  type InterviewStep,
} from "@/lib/interview";
import { Body, Button, Choice, Display, Eyebrow, FadeIn, Field, ProgressBar, Rich, Screen, Small, Title } from "@/components/ui";

type Answers = Record<string, InterviewAnswer>;
const storageKey = (uid: string) => `essense:interview:${uid}`;

// The sign-up interview (content lives in lib/interview.ts). One moment per
// screen; the format changes every few cards. Progress is kept on the device,
// so closing the app mid-way picks up where you left off.
export default function Interview() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [restored, setRestored] = useState(false);
  const [quip, setQuip] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (!uid) return;
    AsyncStorage.getItem(storageKey(uid))
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as { index?: number; answers?: Answers };
        if (saved.answers) setAnswers(saved.answers);
        if (typeof saved.index === "number" && saved.index < INTERVIEW.length) setIndex(saved.index);
      })
      .catch(() => {})
      .finally(() => setRestored(true));
  }, [uid]);

  useEffect(() => {
    if (!uid || !restored) return;
    AsyncStorage.setItem(storageKey(uid), JSON.stringify({ index, answers })).catch(() => {});
  }, [uid, restored, index, answers]);

  const step = INTERVIEW[index];
  const answeredCount = QUESTION_STEPS.filter((s) => answers[stepKey(s)] && answers[stepKey(s)].kind !== "skip").length;
  const position = QUESTION_STEPS.findIndex((s) => s === step);
  const progress = step?.kind === "finale" ? 1 : Math.max(0, position) / QUESTION_STEPS.length;
  const chapter = useMemo(() => {
    for (let i = index; i >= 0; i--) {
      const s = INTERVIEW[i];
      if (s.kind === "chapter") return s;
    }
    return null;
  }, [index]);

  function goNext(after = 0, line?: string | null) {
    if (busy.current) return;
    busy.current = true;
    if (line) setQuip(line);
    setTimeout(() => {
      setQuip(null);
      setHistory((h) => [...h, index]);
      setIndex((i) => Math.min(i + 1, INTERVIEW.length - 1));
      busy.current = false;
    }, after);
  }

  function goBack() {
    if (!history.length || busy.current) return;
    haptic.tap();
    setQuip(null);
    setIndex(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  }

  function answer(key: string, a: InterviewAnswer, opts: { hold?: number; quip?: string | null } = {}) {
    setAnswers((prev) => ({ ...prev, [key]: a }));
    if (a.kind !== "skip") haptic.success();
    goNext(opts.hold ?? 420, opts.quip);
  }

  async function finish() {
    if (!session) return;
    setSaving(true);
    const questionnaire = buildQuestionnaire(answers);
    const { error } = await supabase.from("profiles").update({ questionnaire }).eq("id", session.user.id);
    setSaving(false);
    if (error) return notify("Couldn't save your answers", `${error.message}\n\nYour answers are still on this phone. Try again in a moment.`);
    AsyncStorage.removeItem(storageKey(session.user.id)).catch(() => {});
    router.replace("/(onboarding)/physical-description");
  }

  if (!restored && uid) return <Screen mood="night">{null}</Screen>;

  return (
    <Screen mood="night" keyboard scroll contentStyle={styles.content}>
      <View style={styles.head}>
        <Pressable
          onPress={goBack}
          disabled={!history.length}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Previous question"
          style={[styles.backBtn, !history.length && { opacity: 0 }]}
        >
          <Small tone="nightSoft" style={styles.backText}>
            ←
          </Small>
        </Pressable>
        <View style={styles.headMid}>
          <Eyebrow tone="gold">{chapter ? `Chapter ${chapter.n} · ${chapter.title}` : "The interview"}</Eyebrow>
        </View>
        <View style={styles.backBtn} />
      </View>
      <ProgressBar value={progress} night />

      <View style={styles.stage} key={index}>
        {step && (
          <StepView
            step={step}
            answer={answers[isQuestion(step) ? stepKey(step) : ""]}
            onAnswer={answer}
            onNext={() => goNext(0)}
            answeredCount={answeredCount}
            saving={saving}
            onFinish={finish}
          />
        )}
      </View>

      {quip ? (
        <FadeIn duration={260} style={styles.quip}>
          <Small tone="gold" center style={styles.quipText}>
            {quip}
          </Small>
        </FadeIn>
      ) : null}
    </Screen>
  );
}

interface StepProps {
  step: InterviewStep;
  answer?: InterviewAnswer;
  onAnswer: (key: string, a: InterviewAnswer, opts?: { hold?: number; quip?: string | null }) => void;
  onNext: () => void;
  answeredCount: number;
  saving: boolean;
  onFinish: () => void;
}

function StepView(props: StepProps) {
  const { step } = props;
  switch (step.kind) {
    case "chapter":
      return <ChapterCard step={step} onNext={props.onNext} />;
    case "duel":
      return <DuelCard {...props} step={step} />;
    case "scenario":
      return <ScenarioCard {...props} step={step} />;
    case "pick":
      return <PickCard {...props} step={step} />;
    case "scale":
      return <ScaleCard {...props} step={step} />;
    case "multi":
      return <MultiCard {...props} step={step} />;
    case "availability":
      return <AvailabilityCard {...props} step={step} />;
    case "open":
      return <OpenCard {...props} step={step} />;
    case "finish":
      return <FinishCard {...props} step={step} />;
    case "finale":
      return <Finale answered={props.answeredCount} saving={props.saving} onFinish={props.onFinish} />;
  }
}

const promptStyle = [{ fontFamily: theme.fonts.displayMedium, fontSize: 28, lineHeight: 36, color: theme.colors.onNight, letterSpacing: -0.3 }];
const emStyle = { color: theme.colors.gold };

function Prompt({ text }: { text: string }) {
  return (
    <FadeIn>
      <Rich text={text} base={promptStyle} em={emStyle} />
    </FadeIn>
  );
}

function ChapterCard({ step, onNext }: { step: Extract<InterviewStep, { kind: "chapter" }>; onNext: () => void }) {
  return (
    <View style={styles.chapter}>
      <FadeIn>
        <Display tone="gold" style={styles.chapterNum}>
          {String(step.n).padStart(2, "0")}
        </Display>
      </FadeIn>
      <FadeIn delay={150}>
        <Title tone="night" style={styles.chapterTitle}>
          {step.title}
        </Title>
      </FadeIn>
      <FadeIn delay={300}>
        <Body tone="nightSoft" style={styles.chapterLine}>
          {step.line}
        </Body>
      </FadeIn>
      <FadeIn delay={550} style={styles.bottom}>
        <Button label={step.n === 1 ? "Let's go" : "Keep going"} variant="gold" onPress={onNext} />
      </FadeIn>
    </View>
  );
}

function DuelCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "duel" }> }) {
  const chosen = answer?.kind === "choice" ? answer.value : null;
  const pick = (side: "a" | "b") => onAnswer(step.key, { kind: "choice", value: step[side].label }, { hold: 520 });
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        This or that
      </Small>
      <Prompt text={step.prompt} />
      <View style={styles.duel}>
        <FadeIn delay={120}>
          <DuelSide side={step.a} selected={chosen === step.a.label} dimmed={!!chosen && chosen !== step.a.label} onPress={() => pick("a")} />
        </FadeIn>
        <FadeIn delay={200} style={styles.orWrap}>
          <View style={styles.orLine} />
          <Small tone="gold" style={styles.or}>
            or
          </Small>
          <View style={styles.orLine} />
        </FadeIn>
        <FadeIn delay={280}>
          <DuelSide side={step.b} selected={chosen === step.b.label} dimmed={!!chosen && chosen !== step.b.label} onPress={() => pick("b")} />
        </FadeIn>
      </View>
    </View>
  );
}

function DuelSide({ side, selected, dimmed, onPress }: { side: { label: string; emoji: string }; selected: boolean; dimmed: boolean; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (selected) {
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.04, useNativeDriver: true, speed: 30, bounciness: 12 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30 }),
      ]).start();
    }
  }, [selected, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }], opacity: dimmed ? 0.35 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={side.label}
        accessibilityState={{ selected }}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={[styles.duelSide, selected && styles.duelSelected]}
      >
        <Body style={styles.duelEmoji}>{side.emoji}</Body>
        <Body tone={selected ? "ink" : "night"} style={[styles.duelLabel, selected && { color: theme.colors.nightDeep }]}>
          {side.label}
        </Body>
      </Pressable>
    </Animated.View>
  );
}

function ScenarioCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "scenario" }> }) {
  const chosen = answer?.kind === "choice" ? answer.value : null;
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        Scenario
      </Small>
      <Prompt text={step.prompt} />
      <View style={styles.options}>
        {step.options.map((o, i) => (
          <FadeIn key={o.label} delay={100 + i * 70}>
            <Choice
              night
              emoji={o.emoji}
              label={o.label}
              selected={chosen === o.label}
              onPress={() => onAnswer(step.key, { kind: "choice", value: o.label }, { hold: 1100, quip: step.quip })}
            />
          </FadeIn>
        ))}
      </View>
    </View>
  );
}

function PickCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "pick" }> }) {
  const chosen = answer?.kind === "choice" ? answer.value : null;
  return (
    <View style={styles.body}>
      <Prompt text={step.ask} />
      <View style={styles.options}>
        {step.question.options?.map((o, i) => (
          <FadeIn key={o.value} delay={100 + i * 70}>
            <Choice
              night
              emoji={step.emojis[o.value]}
              label={o.label}
              selected={chosen === o.value}
              onPress={() =>
                onAnswer(step.question.key, { kind: "choice", value: o.value }, { hold: step.quips?.[o.value] ? 1300 : 480, quip: step.quips?.[o.value] })
              }
            />
          </FadeIn>
        ))}
      </View>
    </View>
  );
}

function ScaleCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "scale" }> }) {
  const chosen = answer?.kind === "scale" ? answer.value : null;
  const stops = [1, 2, 3, 4, 5] as const;
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        Vibe check
      </Small>
      <Prompt text={step.prompt} />
      <FadeIn delay={150} style={styles.scale}>
        <View style={styles.poles}>
          <View style={styles.pole}>
            <Body style={styles.poleEmoji}>{step.low.emoji}</Body>
            <Small tone="nightSoft">{step.low.label}</Small>
          </View>
          <View style={[styles.pole, { alignItems: "flex-end" }]}>
            <Body style={styles.poleEmoji}>{step.high.emoji}</Body>
            <Small tone="nightSoft" style={{ textAlign: "right" }}>
              {step.high.label}
            </Small>
          </View>
        </View>
        <View style={styles.stops}>
          <View style={styles.stopLine} />
          {stops.map((v) => {
            const size = 26 + Math.abs(v - 3) * 8;
            const on = chosen === v;
            return (
              <Pressable
                key={v}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`${v} of 5`}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.tap();
                  onAnswer(step.key, { kind: "scale", value: v }, { hold: 480 });
                }}
                style={[styles.stop, { width: size, height: size, borderRadius: size / 2 }, on && styles.stopOn]}
              />
            );
          })}
        </View>
      </FadeIn>
    </View>
  );
}

function MultiCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "multi" }> }) {
  const max = step.question.maxSelect ?? 3;
  const [picks, setPicks] = useState<string[]>(answer?.kind === "multi" ? answer.values : []);
  const toggle = (v: string) =>
    setPicks((p) => (p.includes(v) ? p.filter((x) => x !== v) : p.length < max ? [...p, v] : p));
  return (
    <View style={styles.body}>
      <Prompt text={step.ask} />
      <FadeIn delay={120} style={styles.cloud}>
        {step.question.options?.map((o) => (
          <Choice key={o.value} compact night emoji={step.emojis[o.value]} label={o.label} selected={picks.includes(o.value)} onPress={() => toggle(o.value)} />
        ))}
      </FadeIn>
      <View style={styles.bottom}>
        <Small tone="nightMuted" center style={{ marginBottom: 10 }}>
          {picks.length} of {max} picked
        </Small>
        <Button
          label={picks.length === max ? "Lock them in" : `Pick ${max - picks.length} more`}
          variant="gold"
          disabled={picks.length === 0}
          onPress={() => onAnswer(step.question.key, { kind: "multi", values: picks }, { hold: 1100, quip: "A person emerges. I can see your Saturdays." })}
        />
      </View>
    </View>
  );
}

function AvailabilityCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "availability" }> }) {
  const [picks, setPicks] = useState<string[]>(answer?.kind === "multi" ? answer.values : []);
  const toggle = (v: string) => setPicks((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        Pick all that work
      </Small>
      <Prompt text={step.ask} />
      <View style={styles.options}>
        {AVAILABILITY.map((o, i) => (
          <FadeIn key={o.value} delay={100 + i * 70}>
            <Choice night emoji={o.emoji} label={o.label} selected={picks.includes(o.value)} onPress={() => toggle(o.value)} />
          </FadeIn>
        ))}
      </View>
      <View style={styles.bottom}>
        <Button label="That's when I'm free" variant="gold" disabled={!picks.length} onPress={() => onAnswer("availability", { kind: "multi", values: picks })} />
      </View>
    </View>
  );
}

function OpenCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "open" }> }) {
  const [text, setText] = useState(answer?.kind === "text" ? answer.text : "");
  const ready = text.trim().length >= 3;
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        In your words
      </Small>
      <Prompt text={step.prompt} />
      <FadeIn delay={150} style={styles.writeWrap}>
        <Field night multiline value={text} onChangeText={setText} placeholder={step.spark} style={styles.textArea} autoFocus={Platform.OS !== "web"} />
        <Small tone="nightMuted" style={styles.hint}>
          {step.note ?? "A few sentences is perfect. Tap the mic on your keyboard to talk instead."}
        </Small>
      </FadeIn>
      <View style={styles.bottomRow}>
        {step.skippable ? (
          <Button label="Skip" variant="ghost" small onPress={() => onAnswer(step.key, { kind: "skip" }, { hold: 0 })} style={styles.skip} />
        ) : (
          <View />
        )}
        <Button label="Next" variant="gold" disabled={!ready} onPress={() => onAnswer(step.key, { kind: "text", text })} style={styles.next} />
      </View>
    </View>
  );
}

function FinishCard({ step, answer, onAnswer }: StepProps & { step: Extract<InterviewStep, { kind: "finish" }> }) {
  const [text, setText] = useState(answer?.kind === "text" ? answer.text : "");
  const ready = text.trim().length >= 2;
  return (
    <View style={styles.body}>
      <Small tone="nightMuted" style={styles.kicker}>
        Finish the sentence
      </Small>
      <FadeIn>
        <Display tone="gold" style={styles.stem}>
          {step.stem}
        </Display>
      </FadeIn>
      <FadeIn delay={150} style={styles.writeWrap}>
        <Field night big multiline value={text} onChangeText={setText} placeholder={step.placeholder} style={styles.finishInput} autoFocus={Platform.OS !== "web"} />
      </FadeIn>
      <View style={styles.bottomRow}>
        {step.skippable ? (
          <Button label="Skip" variant="ghost" small onPress={() => onAnswer(step.key, { kind: "skip" }, { hold: 0 })} style={styles.skip} />
        ) : (
          <View />
        )}
        <Button label="Next" variant="gold" disabled={!ready} onPress={() => onAnswer(step.key, { kind: "text", text })} style={styles.next} />
      </View>
    </View>
  );
}

// A small constellation: one star for every answer, drawn in on arrival.
function Finale({ answered, saving, onFinish }: { answered: number; saving: boolean; onFinish: () => void }) {
  const stars = useMemo(() => {
    const out: { x: number; y: number; s: number }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < Math.max(8, answered); i++) out.push({ x: rnd() * 100, y: rnd() * 100, s: 3 + rnd() * 5 });
    return out;
  }, [answered]);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    haptic.success();
    Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [v]);
  return (
    <View style={styles.body}>
      <View style={styles.sky}>
        {stars.map((st, i) => (
          <Animated.View
            key={i}
            style={[
              styles.star,
              {
                left: `${st.x}%`,
                top: `${st.y}%`,
                width: st.s,
                height: st.s,
                borderRadius: st.s,
                opacity: v.interpolate({ inputRange: [0, Math.min(0.95, (i + 1) / stars.length), 1], outputRange: [0, 1, 1] }),
              },
            ]}
          />
        ))}
      </View>
      <FadeIn delay={600}>
        <Eyebrow tone="gold">{answered} answers</Eyebrow>
      </FadeIn>
      <FadeIn delay={800}>
        <Title tone="night" style={styles.finaleTitle}>
          That's the first chapter of you.
        </Title>
      </FadeIn>
      <FadeIn delay={1000}>
        <Body tone="nightSoft">
          From here it's a few new questions a day. After five days, we start looking for someone worth meeting. You'll never see a profile, and nobody sees yours.
        </Body>
      </FadeIn>
      <FadeIn delay={1300} style={styles.bottom}>
        <Button label="One last thing" variant="gold" loading={saving} onPress={onFinish} />
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 4, paddingBottom: 20 },
  head: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  headMid: { flex: 1, alignItems: "center" },
  backBtn: { width: 32 },
  backText: { fontSize: 22, lineHeight: 26 },
  stage: { flex: 1, paddingTop: 28 },
  body: { flex: 1 },
  kicker: { fontFamily: theme.fonts.bodySemi, letterSpacing: 1.4, textTransform: "uppercase", fontSize: 11, marginBottom: 12 },
  chapter: { flex: 1, justifyContent: "center" },
  chapterNum: { fontSize: 72, lineHeight: 76, letterSpacing: -2, marginBottom: 8, fontFamily: theme.fonts.displayLight },
  chapterTitle: { fontSize: 36, lineHeight: 42, marginBottom: 14 },
  chapterLine: { fontSize: 17, lineHeight: 26, maxWidth: 340 },
  bottom: { marginTop: "auto", paddingTop: 24 },
  bottomRow: { marginTop: "auto", paddingTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  skip: { minWidth: 90 },
  next: { flex: 1, maxWidth: 220 },
  duel: { marginTop: 32, gap: 4 },
  duelSide: {
    borderRadius: theme.radius.card,
    paddingVertical: 24,
    paddingHorizontal: 20,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1.5,
    borderColor: theme.colors.nightLine,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  duelSelected: { backgroundColor: theme.colors.gold, borderColor: theme.colors.gold },
  duelEmoji: { fontSize: 32, lineHeight: 38 },
  duelLabel: { flex: 1, fontFamily: theme.fonts.displayMedium, fontSize: 20, lineHeight: 26 },
  orWrap: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 8 },
  orLine: { flex: 1, height: 1, backgroundColor: theme.colors.nightLine },
  or: { fontFamily: theme.fonts.displayItalic, fontSize: 16 },
  options: { marginTop: 28, gap: 10 },
  scale: { marginTop: 48 },
  poles: { flexDirection: "row", justifyContent: "space-between", marginBottom: 22, gap: 16 },
  pole: { flex: 1, gap: 4 },
  poleEmoji: { fontSize: 28, lineHeight: 34 },
  stops: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 50 },
  stopLine: { position: "absolute", left: 20, right: 20, height: 2, backgroundColor: theme.colors.nightLine },
  stop: { backgroundColor: theme.colors.night, borderWidth: 2, borderColor: theme.colors.onNightMuted },
  stopOn: { backgroundColor: theme.colors.gold, borderColor: theme.colors.gold },
  cloud: { marginTop: 24, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  writeWrap: { marginTop: 24, gap: 10 },
  textArea: { minHeight: 150, textAlignVertical: "top", fontSize: 17, lineHeight: 25 },
  hint: { marginLeft: 4 },
  stem: { fontSize: 32, lineHeight: 40, fontFamily: theme.fonts.displayItalic, marginTop: 4 },
  finishInput: { minHeight: 110, textAlignVertical: "top" },
  quip: { position: "absolute", left: 24, right: 24, bottom: 96 },
  quipText: { fontFamily: theme.fonts.displayItalic, fontSize: 17, lineHeight: 24 },
  sky: { height: 220, marginBottom: 24 },
  star: { position: "absolute", backgroundColor: theme.colors.gold },
  finaleTitle: { fontSize: 34, lineHeight: 40, marginVertical: 12 },
});
