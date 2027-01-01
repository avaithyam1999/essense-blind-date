import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { notify } from "@/lib/notify";
import { haptic } from "@/lib/haptics";
import { theme } from "@/lib/theme";
import { Body, Button, Choice, Em, Eyebrow, FadeIn, Field, Label, Screen, Small, Title } from "@/components/ui";

// "The look": a few picks, no photos. Race and ethnicity are never asked.
// A tasteful line (hair, overall stature, style) may appear on a date card;
// physical details are otherwise only used for the other person's private
// preferences and never rank anyone.
interface Option {
  value: string;
  label: string;
}

const HAIR_COLORS: Option[] = [
  { value: "black", label: "Black" },
  { value: "dark brown", label: "Dark brown" },
  { value: "light brown", label: "Light brown" },
  { value: "blonde", label: "Blonde" },
  { value: "red", label: "Red" },
  { value: "gray", label: "Gray or silver" },
  { value: "shaved", label: "Shaved or bald" },
  { value: "other", label: "Something else" },
];

const EYE_COLORS: Option[] = [
  { value: "brown", label: "Brown" },
  { value: "hazel", label: "Hazel" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue" },
  { value: "gray", label: "Gray" },
  { value: "other", label: "Something else" },
];

const HEIGHT_BANDS: Option[] = [
  { value: "under 5'3", label: "Under 5'3\"" },
  { value: "5'3 to 5'6", label: "5'3\"–5'6\"" },
  { value: "5'7 to 5'10", label: "5'7\"–5'10\"" },
  { value: "5'11 to 6'2", label: "5'11\"–6'2\"" },
  { value: "over 6'2", label: "Over 6'2\"" },
];

const BUILDS: Option[] = [
  { value: "slim", label: "Slim" },
  { value: "average", label: "Average" },
  { value: "athletic", label: "Athletic" },
  { value: "curvy", label: "Curvy" },
  { value: "broad", label: "Broad" },
];

const STYLES = ["Classic", "Streetwear", "Athleisure", "Minimal", "Artsy", "Preppy", "Boho", "Edgy", "Dressed up", "Comfy first"];
const ENERGIES = ["Warm", "Calm", "Big energy", "Dry wit", "Bubbly", "Thoughtful", "Mysterious", "Goofy"];

export default function PhysicalDescription() {
  const { session } = useAuth();
  const [hairColor, setHairColor] = useState<string | null>(null);
  const [eyeColor, setEyeColor] = useState<string | null>(null);
  const [heightBand, setHeightBand] = useState<string | null>(null);
  const [build, setBuild] = useState<string | null>(null);
  const [style, setStyle] = useState<string[]>([]);
  const [energy, setEnergy] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const ready = hairColor && eyeColor && style.length && energy.length;

  function toggle(list: string[], set: (v: string[]) => void, v: string, max: number) {
    set(list.includes(v) ? list.filter((x) => x !== v) : list.length < max ? [...list, v] : list);
  }

  async function finish() {
    if (!ready) return notify("Almost there", "Hair, eyes, a style and an energy are all we need. Height and build are up to you.");
    if (!session) return;
    setSubmitting(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        physical_description: {
          hair_color: hairColor,
          eye_color: eyeColor,
          height_band: heightBand,
          build,
          style_and_vibe: style.join(", "),
          energy_others_notice: energy.join(", "),
          favorite_feature: notice.trim(),
          signature_detail: notice.trim() || null,
        },
        onboarding_complete: true,
      })
      .eq("id", session.user.id);
    setSubmitting(false);
    if (error) return notify("Couldn't save", error.message);
    haptic.success();
    // Builds the first version of how Essense understands this person. Best
    // effort: if it fails, the daily questions rebuild it later.
    supabase.functions.invoke("seed-user-model").catch(() => {});
    router.replace("/(main)/home");
  }

  return (
    <Screen mood="night" scroll keyboard contentStyle={styles.content}>
      <FadeIn>
        <Eyebrow tone="gold">Last step · The look</Eyebrow>
      </FadeIn>
      <FadeIn delay={80}>
        <Title tone="night" style={styles.title}>
          No photos. <Em style={{ color: theme.colors.gold }}>Just a sketch.</Em>
        </Title>
      </FadeIn>
      <FadeIn delay={160}>
        <Body tone="nightSoft">
          Your date gets a light, kind description before you meet, the way a friend would describe you. Never a photo, and nothing that ranks anyone.
        </Body>
      </FadeIn>

      <Group title="Hair">
        {HAIR_COLORS.map((o) => (
          <Choice key={o.value} compact night label={o.label} selected={hairColor === o.value} onPress={() => setHairColor(o.value)} />
        ))}
      </Group>
      <Group title="Eyes">
        {EYE_COLORS.map((o) => (
          <Choice key={o.value} compact night label={o.label} selected={eyeColor === o.value} onPress={() => setEyeColor(o.value)} />
        ))}
      </Group>
      <Group title="Your style" hint="Up to 2">
        {STYLES.map((s) => (
          <Choice key={s} compact night label={s} selected={style.includes(s)} onPress={() => toggle(style, setStyle, s, 2)} />
        ))}
      </Group>
      <Group title="The energy you walk in with" hint="Up to 2">
        {ENERGIES.map((s) => (
          <Choice key={s} compact night label={s} selected={energy.includes(s)} onPress={() => toggle(energy, setEnergy, s, 2)} />
        ))}
      </Group>
      <Group title="Height" hint="Optional">
        {HEIGHT_BANDS.map((o) => (
          <Choice key={o.value} compact night label={o.label} selected={heightBand === o.value} onPress={() => setHeightBand(heightBand === o.value ? null : o.value)} />
        ))}
      </Group>
      <Group title="Build" hint="Optional">
        {BUILDS.map((o) => (
          <Choice key={o.value} compact night label={o.label} selected={build === o.value} onPress={() => setBuild(build === o.value ? null : o.value)} />
        ))}
      </Group>
      <View style={styles.group}>
        <View style={styles.groupHead}>
          <Label style={styles.groupTitle}>What do people notice first?</Label>
          <Small tone="nightMuted">Optional</Small>
        </View>
        <Field night placeholder="My laugh, my tattoos, the glasses…" value={notice} onChangeText={setNotice} maxLength={120} />
      </View>

      <View style={styles.bottom}>
        <Button label="Finish" variant="gold" onPress={finish} loading={submitting} disabled={!ready} />
      </View>
    </Screen>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Label style={styles.groupTitle}>{title}</Label>
        {hint ? <Small tone="nightMuted">{hint}</Small> : null}
      </View>
      <View style={styles.cloud}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 28 },
  title: { fontSize: 34, lineHeight: 40, marginTop: 10, marginBottom: 10 },
  group: { marginTop: 28, gap: 12 },
  groupHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  groupTitle: { color: theme.colors.onNight },
  cloud: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bottom: { marginTop: 36 },
});
