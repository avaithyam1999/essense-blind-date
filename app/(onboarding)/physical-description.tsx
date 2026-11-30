import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from "react-native";
import { notify } from "@/lib/notify";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { theme } from "@/lib/theme";

// Structured, non-photo physical description. Hair and eye color are simple
// picks; height and build are optional and use neutral words only. Race and
// ethnicity are never asked. A tasteful line (hair color, overall stature)
// may appear on a date card; physical details are otherwise used only for
// the other person's private preferences and never rank anyone.
export default function PhysicalDescription() {
  const { session } = useAuth();
  const [favoriteFeature, setFavoriteFeature] = useState("");
  const [styleAndVibe, setStyleAndVibe] = useState("");
  const [hairColor, setHairColor] = useState<string | null>(null);
  const [eyeColor, setEyeColor] = useState<string | null>(null);
  const [heightBand, setHeightBand] = useState<string | null>(null);
  const [build, setBuild] = useState<string | null>(null);
  const [hair, setHair] = useState("");
  const [signatureDetail, setSignatureDetail] = useState("");
  const [energyOthersNotice, setEnergyOthersNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const requiredFilled =
    hairColor && eyeColor && favoriteFeature.trim() && styleAndVibe.trim() && energyOthersNotice.trim();

  async function handleFinish() {
    if (!requiredFilled) {
      notify("A few required fields left", "Hair color, eye color, favorite feature, style & vibe, and how people describe your energy are required. Height, build, hair style and signature detail are optional.");
      return;
    }
    if (!session) return;

    setSubmitting(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        physical_description: {
          favorite_feature: favoriteFeature.trim(),
          style_and_vibe: styleAndVibe.trim(),
          hair_color: hairColor,
          eye_color: eyeColor,
          height_band: heightBand,
          build,
          hair: hair.trim() || null,
          signature_detail: signatureDetail.trim() || null,
          energy_others_notice: energyOthersNotice.trim(),
        },
        onboarding_complete: true,
      })
      .eq("id", session.user.id);
    setSubmitting(false);

    if (error) {
      notify("Couldn't save", error.message);
      return;
    }
    // Builds the first version of how Essense understands this person. Best
    // effort: if it fails, the daily-question flow rebuilds it later.
    supabase.functions.invoke("seed-user-model").catch(() => {});
    router.replace("/(main)/swipe");
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>Step 4 of 4</Text>
      <Text style={styles.title}>The look</Text>
      <Text style={styles.subtitle}>No photos, ever. A light touch of this (like your hair color) may show up when you're suggested to someone. The rest stays private.</Text>

      <Picker label="Hair color" options={HAIR_COLORS} value={hairColor} onChange={setHairColor} />
      <Picker label="Eye color" options={EYE_COLORS} value={eyeColor} onChange={setEyeColor} />
      <Picker label="Height" options={HEIGHT_BANDS} value={heightBand} onChange={setHeightBand} optional />
      <Picker label="Build" options={BUILDS} value={build} onChange={setBuild} optional />

      <Field label="Favorite physical feature" placeholder="e.g. My hands -- always covered in clay." value={favoriteFeature} onChangeText={setFavoriteFeature} />
      <Field label="Style & vibe" placeholder="e.g. Effortless and earthy, thrifted linen over anything trendy." value={styleAndVibe} onChangeText={setStyleAndVibe} />

      <Field label="What people notice about your energy" placeholder="e.g. Warm and a little chaotic in the best way" value={energyOthersNotice} onChangeText={setEnergyOthersNotice} />
      <Field label="Hair style" placeholder="e.g. Usually in a messy bun" value={hair} onChangeText={setHair} optional />
      <Field label="A signature detail (optional)" placeholder="e.g. Always has at least one ring she made herself." value={signatureDetail} onChangeText={setSignatureDetail} optional />

      <Pressable style={styles.button} onPress={handleFinish} disabled={submitting}>
        <Text style={styles.buttonText}>{submitting ? "Finishing up..." : "Finish setting up my profile"}</Text>
      </Pressable>
    </ScrollView>
  );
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
  { value: "5'3 to 5'6", label: "5'3\" to 5'6\"" },
  { value: "5'7 to 5'10", label: "5'7\" to 5'10\"" },
  { value: "5'11 to 6'2", label: "5'11\" to 6'2\"" },
  { value: "over 6'2", label: "Over 6'2\"" },
];

const BUILDS: Option[] = [
  { value: "slim", label: "Slim" },
  { value: "average", label: "Average" },
  { value: "athletic", label: "Athletic" },
  { value: "curvy", label: "Curvy" },
  { value: "broad", label: "Broad" },
];

interface Option {
  value: string;
  label: string;
}

// Tap to pick, tap again to clear (so optional picks can be left empty).
function Picker({
  label,
  options,
  value,
  onChange,
  optional,
}: {
  label: string;
  options: Option[];
  value: string | null;
  onChange: (v: string | null) => void;
  optional?: boolean;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.label}>
        {label} {optional && <Text style={styles.optionalTag}>optional</Text>}
      </Text>
      <View style={styles.chipRow}>
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(selected ? null : o.value)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Field({
  label,
  placeholder,
  value,
  onChangeText,
  optional,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (t: string) => void;
  optional?: boolean;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.label}>
        {label} {optional && <Text style={styles.optionalTag}>optional</Text>}
      </Text>
      <TextInput style={styles.input} placeholder={placeholder} placeholderTextColor={theme.colors.textMuted} value={value} onChangeText={onChangeText} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: theme.colors.bg, padding: 24, paddingTop: 60, paddingBottom: 60 },
  eyebrow: { fontSize: 12, letterSpacing: 1.5, textTransform: "uppercase", color: theme.colors.accent, fontWeight: "600", marginBottom: 8 },
  title: { fontSize: 26, color: theme.colors.textPrimary, marginBottom: 6 },
  subtitle: { fontSize: 13, color: theme.colors.textSecondary, marginBottom: 24 },
  label: { fontSize: 13, color: theme.colors.textSecondary, marginBottom: 8, fontWeight: "600" },
  optionalTag: { color: theme.colors.textMuted, fontWeight: "400", fontStyle: "italic" },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.control,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: theme.colors.textPrimary,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.pill, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#fff" },
  chipSelected: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
  chipText: { fontSize: 13, color: theme.colors.textSecondary },
  chipTextSelected: { color: "#fff" },
  button: { backgroundColor: theme.colors.accent, borderRadius: theme.radius.pill, paddingVertical: 15, alignItems: "center", marginTop: 12 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
