import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from "react-native";
import { notify } from "@/lib/notify";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthProvider";
import { theme } from "@/lib/theme";
import type { Gender } from "@/lib/types";
import { MIN_AGE, parseBirthdate } from "@/lib/age";

const GENDERS: Gender[] = ["woman", "man", "nonbinary"];
const MAX_AGE = 99;

export default function BasicInfo() {
  const { session } = useAuth();
  const [name, setName] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [year, setYear] = useState("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [seeking, setSeeking] = useState<Gender[]>([]);
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function toggleSeeking(g: Gender) {
    setSeeking((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  }

  async function handleContinue() {
    const minNum = parseInt(ageMin, 10);
    const maxNum = parseInt(ageMax, 10);
    const hasBirthday = month.trim() && day.trim() && year.trim();
    if (!name.trim() || !hasBirthday || !gender || seeking.length === 0 || !city.trim() || !minNum || !maxNum) {
      notify("A few fields still need filling in", "Name, birthday, gender, who you're interested in, the age range you'd date, and city are all required.");
      return;
    }
    const born = parseBirthdate(month, day, year);
    if ("error" in born) {
      notify("Check your birthday", born.error);
      return;
    }
    if (born.age < MIN_AGE) {
      notify("Essense is 21+", "You need to be at least 21 to join.");
      return;
    }
    if (minNum < MIN_AGE || maxNum > MAX_AGE || minNum > maxNum) {
      notify("Check your age range", `Pick a range between ${MIN_AGE} and ${MAX_AGE}, with the youngest age first.`);
      return;
    }
    if (!session) return;

    setSubmitting(true);
    const { error } = await supabase.from("profiles").upsert(
      {
        id: session.user.id,
        name: name.trim(),
        birthdate: born.birthdate,
        age: born.age, // the database recomputes this from birthdate
        age_min_pref: minNum,
        age_max_pref: maxNum,
        gender,
        seeking,
        city: city.trim(),
        neighborhood: neighborhood.trim() || null,
        onboarding_complete: false,
      },
      { onConflict: "id" }
    );
    setSubmitting(false);

    if (error) {
      notify("Couldn't save", error.message);
      return;
    }
    router.push("/(onboarding)/questionnaire");
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>Step 1 of 4</Text>
      <Text style={styles.title}>The basics</Text>
      <Text style={styles.subtitle}>This won't be shown until someone matches with you.</Text>

      <TextInput style={styles.input} placeholder="First name" placeholderTextColor={theme.colors.textMuted} value={name} onChangeText={setName} />
      <Text style={styles.label}>Birthday (21+)</Text>
      <View style={styles.rangeRow}>
        <TextInput
          style={[styles.input, styles.rangeInput]}
          placeholder="MM"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
          maxLength={2}
          value={month}
          onChangeText={setMonth}
        />
        <TextInput
          style={[styles.input, styles.rangeInput]}
          placeholder="DD"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
          maxLength={2}
          value={day}
          onChangeText={setDay}
        />
        <TextInput
          style={[styles.input, styles.yearInput]}
          placeholder="YYYY"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
          maxLength={4}
          value={year}
          onChangeText={setYear}
        />
      </View>

      <Text style={styles.label}>Ages you'd like to meet</Text>
      <View style={styles.rangeRow}>
        <TextInput
          style={[styles.input, styles.rangeInput]}
          placeholder="From (21+)"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
          value={ageMin}
          onChangeText={setAgeMin}
        />
        <Text style={styles.rangeDash}>to</Text>
        <TextInput
          style={[styles.input, styles.rangeInput]}
          placeholder="To"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
          value={ageMax}
          onChangeText={setAgeMax}
        />
      </View>

      <Text style={styles.label}>I am</Text>
      <View style={styles.chipRow}>
        {GENDERS.map((g) => (
          <Pressable key={g} onPress={() => setGender(g)} style={[styles.chip, gender === g && styles.chipSelected]}>
            <Text style={[styles.chipText, gender === g && styles.chipTextSelected]}>{g}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Interested in (select all that apply)</Text>
      <View style={styles.chipRow}>
        {GENDERS.map((g) => (
          <Pressable key={g} onPress={() => toggleSeeking(g)} style={[styles.chip, seeking.includes(g) && styles.chipSelected]}>
            <Text style={[styles.chipText, seeking.includes(g) && styles.chipTextSelected]}>{g}</Text>
          </Pressable>
        ))}
      </View>

      <TextInput style={styles.input} placeholder="City (e.g. Austin, TX)" placeholderTextColor={theme.colors.textMuted} value={city} onChangeText={setCity} />
      <TextInput
        style={styles.input}
        placeholder="Neighborhood (optional)"
        placeholderTextColor={theme.colors.textMuted}
        value={neighborhood}
        onChangeText={setNeighborhood}
      />

      <Pressable style={styles.button} onPress={handleContinue} disabled={submitting}>
        <Text style={styles.buttonText}>{submitting ? "Saving..." : "Continue"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: theme.colors.bg, padding: 24, paddingTop: 60, paddingBottom: 60 },
  eyebrow: { fontSize: 12, letterSpacing: 1.5, textTransform: "uppercase", color: theme.colors.accent, fontWeight: "600", marginBottom: 8 },
  title: { fontSize: 26, color: theme.colors.textPrimary, marginBottom: 6 },
  subtitle: { fontSize: 13, color: theme.colors.textSecondary, marginBottom: 24 },
  label: { fontSize: 13, color: theme.colors.textSecondary, marginBottom: 8, marginTop: 4, fontWeight: "600" },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.control,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginBottom: 14,
  },
  rangeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  rangeInput: { flex: 1 },
  yearInput: { flex: 1.6 },
  rangeDash: { fontSize: 14, color: theme.colors.textSecondary, marginBottom: 14 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.pill, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: "#fff" },
  chipSelected: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
  chipText: { fontSize: 13, color: theme.colors.textSecondary, textTransform: "capitalize" },
  chipTextSelected: { color: "#fff" },
  button: { backgroundColor: theme.colors.accent, borderRadius: theme.radius.pill, paddingVertical: 15, alignItems: "center", marginTop: 16 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
