import { forwardRef, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import { notify } from "@/lib/notify";
import type { Gender } from "@/lib/types";
import { MIN_AGE, parseBirthdate } from "@/lib/age";
import { BRAND } from "@/lib/brand";
import { ATL_NEIGHBORHOODS } from "@/lib/neighborhoods";
import { Body, Button, Choice, Em, Eyebrow, FadeIn, Field, ProgressBar, Screen, Small, Title } from "@/components/ui";

const GENDERS: { value: Gender; label: string }[] = [
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  { value: "nonbinary", label: "Nonbinary" },
];
const MAX_AGE = 99;
const STEPS = ["name", "birthday", "gender", "seeking", "ages", "area"] as const;
type StepName = (typeof STEPS)[number];

// The basics, one question per screen.
export default function BasicInfo() {
  const { session } = useAuth();
  const [step, setStep] = useState<StepName>("name");
  const [name, setName] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [year, setYear] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [seeking, setSeeking] = useState<Gender[]>([]);
  const [ageMin, setAgeMin] = useState(24);
  const [ageMax, setAgeMax] = useState(34);
  const [area, setArea] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dayRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);

  const i = STEPS.indexOf(step);
  const born = month && day && year.length === 4 ? parseBirthdate(month, day, year) : null;

  // Sensible default range around the person's own age, once we know it.
  useEffect(() => {
    if (born && "age" in born && born.age >= MIN_AGE) {
      setAgeMin(Math.max(MIN_AGE, born.age - 5));
      setAgeMax(Math.min(MAX_AGE, born.age + 6));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [born && "age" in born ? born.age : null]);

  function next() {
    setError(null);
    if (step === "name" && !name.trim()) return setError("Just a first name is fine.");
    if (step === "birthday") {
      if (!born) return setError("Enter your birthday as MM / DD / YYYY.");
      if ("error" in born) return setError(born.error);
      if (born.age < MIN_AGE) return setError(`Essense is for people ${MIN_AGE} and older.`);
    }
    if (step === "gender" && !gender) return setError("Pick the one that fits best.");
    if (step === "seeking" && !seeking.length) return setError("Pick at least one.");
    if (step === "area") return save();
    haptic.soft();
    setStep(STEPS[i + 1]);
  }

  function back() {
    if (i === 0) return;
    setError(null);
    setStep(STEPS[i - 1]);
  }

  async function save() {
    if (!session || !born || "error" in born) return;
    if (!area) return setError("Pick the closest one. It only helps us choose a fair spot.");
    setSubmitting(true);
    const { error: saveError } = await supabase.from("profiles").upsert(
      {
        id: session.user.id,
        name: name.trim(),
        birthdate: born.birthdate,
        age: born.age, // the database recomputes this from birthdate
        age_min_pref: ageMin,
        age_max_pref: ageMax,
        gender,
        seeking,
        city: BRAND.city,
        neighborhood: area,
        onboarding_complete: false,
      },
      { onConflict: "id" }
    );
    setSubmitting(false);
    if (saveError) return notify("Couldn't save", saveError.message);
    router.push("/(onboarding)/questionnaire");
  }

  return (
    <Screen mood="night" keyboard scroll contentStyle={styles.content}>
      <View style={styles.head}>
        <Pressable onPress={back} hitSlop={12} disabled={i === 0} style={[styles.back, i === 0 && { opacity: 0 }]} accessibilityRole="button" accessibilityLabel="Back">
          <Small tone="nightSoft" style={{ fontSize: 22, lineHeight: 26 }}>
            ←
          </Small>
        </Pressable>
        <Eyebrow tone="gold">The basics · {i + 1} of {STEPS.length}</Eyebrow>
        <View style={styles.back} />
      </View>
      <ProgressBar value={(i + 1) / STEPS.length} night />

      <View style={styles.stage} key={step}>
        {step === "name" && (
          <>
            <Q title="First things first." line="What should your date call you?" />
            <FadeIn delay={150} style={styles.field}>
              <Field night big autoFocus placeholder="First name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="givenName" returnKeyType="next" onSubmitEditing={next} maxLength={40} />
              <Small tone="nightMuted">Stays hidden until a few minutes before you meet.</Small>
            </FadeIn>
          </>
        )}

        {step === "birthday" && (
          <>
            <Q title={`Nice to meet you, ${name.trim()}.`} line="When's your birthday?" />
            <FadeIn delay={150} style={styles.field}>
              <View style={styles.dateRow}>
                <DateBox placeholder="MM" value={month} onChange={(v) => { setMonth(v); if (v.length === 2) dayRef.current?.focus(); }} autoFocus />
                <Small tone="nightMuted" style={styles.slash}>/</Small>
                <DateBox ref={dayRef} placeholder="DD" value={day} onChange={(v) => { setDay(v); if (v.length === 2) yearRef.current?.focus(); }} />
                <Small tone="nightMuted" style={styles.slash}>/</Small>
                <DateBox ref={yearRef} placeholder="YYYY" value={year} onChange={setYear} wide onSubmit={next} />
              </View>
              {born && "age" in born && born.age >= MIN_AGE ? (
                <Small tone="gold">You're {born.age}. We only use this to show your age, never your birthday.</Small>
              ) : (
                <Small tone="nightMuted">Essense is 21+. We show your age, never your birthday.</Small>
              )}
            </FadeIn>
          </>
        )}

        {step === "gender" && (
          <>
            <Q title="I am a…" />
            <View style={styles.options}>
              {GENDERS.map((g, n) => (
                <FadeIn key={g.value} delay={100 + n * 70}>
                  <Choice night label={g.label} selected={gender === g.value} onPress={() => setGender(g.value)} />
                </FadeIn>
              ))}
            </View>
          </>
        )}

        {step === "seeking" && (
          <>
            <Q title="I'd like to meet…" line="Pick everyone you're open to." />
            <View style={styles.options}>
              {GENDERS.map((g, n) => (
                <FadeIn key={g.value} delay={100 + n * 70}>
                  <Choice
                    night
                    label={g.value === "man" ? "Men" : g.value === "woman" ? "Women" : "Nonbinary people"}
                    selected={seeking.includes(g.value)}
                    onPress={() => setSeeking((p) => (p.includes(g.value) ? p.filter((x) => x !== g.value) : [...p, g.value]))}
                  />
                </FadeIn>
              ))}
            </View>
          </>
        )}

        {step === "ages" && (
          <>
            <Q title="Between what ages?" line="We'll only suggest people in this range, and only people whose range includes you." />
            <FadeIn delay={150} style={styles.ages}>
              <Stepper label="Youngest" value={ageMin} min={MIN_AGE} max={ageMax} onChange={setAgeMin} />
              <Body tone="nightMuted" style={styles.to}>to</Body>
              <Stepper label="Oldest" value={ageMax} min={ageMin} max={MAX_AGE} onChange={setAgeMax} />
            </FadeIn>
          </>
        )}

        {step === "area" && (
          <>
            <Q title={<>Where in <Em style={{ color: theme.colors.gold }}>Atlanta?</Em></>} line="Just the area. We use it to pick a spot that's fair to both of you, and never show it to anyone." />
            <FadeIn delay={120} style={styles.cloud}>
              {ATL_NEIGHBORHOODS.map((n) => (
                <Choice key={n} compact night label={n} selected={area === n} onPress={() => setArea(n)} />
              ))}
            </FadeIn>
          </>
        )}

        {error ? (
          <FadeIn duration={220} style={styles.error}>
            <Small style={{ color: "#F2B8B0" }}>{error}</Small>
          </FadeIn>
        ) : null}

        <View style={styles.bottom}>
          <Button label={step === "area" ? "Continue" : "Next"} variant="gold" onPress={next} loading={submitting} />
        </View>
      </View>
    </Screen>
  );
}

function Q({ title, line }: { title: React.ReactNode; line?: string }) {
  return (
    <View style={styles.q}>
      <FadeIn>
        <Title tone="night" style={styles.qTitle}>
          {title}
        </Title>
      </FadeIn>
      {line ? (
        <FadeIn delay={80}>
          <Body tone="nightSoft">{line}</Body>
        </FadeIn>
      ) : null}
    </View>
  );
}

const DateBox = forwardRef<
  TextInput,
  { placeholder: string; value: string; onChange: (v: string) => void; wide?: boolean; autoFocus?: boolean; onSubmit?: () => void }
>(function DateBox({ placeholder, value, onChange, wide, autoFocus, onSubmit }, ref) {
  return (
    <View style={wide ? styles.dateWide : styles.dateBox}>
      <Field
        ref={ref}
        night
        big
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, ""))}
        keyboardType="number-pad"
        maxLength={wide ? 4 : 2}
        style={styles.dateInput}
        onSubmitEditing={onSubmit}
      />
    </View>
  );
});

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const bump = (d: number) => {
    const v = Math.min(max, Math.max(min, value + d));
    if (v !== value) {
      haptic.tap();
      onChange(v);
    }
  };
  return (
    <View style={styles.stepper}>
      <Small tone="nightMuted" center>
        {label}
      </Small>
      <Title tone="night" center style={styles.stepperValue}>
        {value}
      </Title>
      <View style={styles.stepperRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} age down`} style={styles.stepBtn} onPress={() => bump(-1)} hitSlop={6}>
          <Body tone="night" style={styles.stepBtnText}>−</Body>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} age up`} style={styles.stepBtn} onPress={() => bump(1)} hitSlop={6}>
          <Body tone="night" style={styles.stepBtnText}>+</Body>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 4, paddingBottom: 20 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  back: { width: 32 },
  stage: { flex: 1, paddingTop: 32 },
  q: { gap: 10 },
  qTitle: { fontSize: 34, lineHeight: 40 },
  field: { marginTop: 28, gap: 12 },
  options: { marginTop: 28, gap: 10 },
  cloud: { marginTop: 24, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dateBox: { width: 84 },
  dateWide: { width: 124 },
  dateInput: { textAlign: "center", paddingHorizontal: 8 },
  slash: { fontSize: 24 },
  ages: { marginTop: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18 },
  to: { marginTop: 8 },
  stepper: { alignItems: "center", gap: 6, padding: 16, borderRadius: theme.radius.card, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: theme.colors.nightLine, minWidth: 130 },
  stepperValue: { fontSize: 48, lineHeight: 54 },
  stepperRow: { flexDirection: "row", gap: 12 },
  stepBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: theme.colors.nightLine, alignItems: "center", justifyContent: "center" },
  stepBtnText: { fontSize: 22, lineHeight: 26 },
  error: { marginTop: 16 },
  bottom: { marginTop: "auto", paddingTop: 24 },
});
