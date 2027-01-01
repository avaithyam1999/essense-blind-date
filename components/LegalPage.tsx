import { ScrollView, StyleSheet, View, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { LEGAL_UPDATED, type LegalSection } from "@/lib/legal";
import { Body, Eyebrow, Heading, Small, Title } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.root} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} hitSlop={12} accessibilityRole="button">
            <Small tone="accent" style={styles.back}>
              ← Back
            </Small>
          </Pressable>
          <Eyebrow>{BRAND.name}</Eyebrow>
          <Title style={styles.title}>{title}</Title>
          <Small>Last updated {LEGAL_UPDATED}</Small>
          {sections.map((s) => (
            <View key={s.heading} style={styles.section} nativeID={s.id}>
              <Heading>{s.heading}</Heading>
              {s.body.map((p, i) => (
                <Body key={i} style={styles.p}>
                  {p}
                </Body>
              ))}
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 24, paddingBottom: 60, maxWidth: 720, width: "100%", alignSelf: "center" },
  back: { fontFamily: theme.fonts.bodySemi, paddingVertical: 8 },
  title: { marginTop: 6, marginBottom: 4 },
  section: { marginTop: 24, gap: 8 },
  p: { fontSize: 15, lineHeight: 23 },
});
