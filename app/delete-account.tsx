import { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useAuth } from "@/lib/AuthProvider";
import { supabase } from "@/lib/supabase";
import { deleteAccount } from "@/lib/home";
import { confirm } from "@/lib/confirm";
import { notify } from "@/lib/notify";
import { BRAND } from "@/lib/brand";
import { theme } from "@/lib/theme";
import { Body, Button, Eyebrow, Heading, Title } from "@/components/ui";

// Public page for deleting an account without the app (Google Play requires
// one). Signed in: delete right here. Signed out: sign in, or email us.
export default function DeleteAccountPage() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);

  async function remove() {
    const sure = await confirm("Delete your account?", "This permanently deletes your account, answers and any date in progress.", "Delete forever", true);
    if (!sure) return;
    setBusy(true);
    const r = await deleteAccount();
    setBusy(false);
    if (!r.ok) return notify("Couldn't delete your account", `${r.message}\n\nEmail ${BRAND.supportEmail} and we'll do it for you.`);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    notify("Your account is deleted");
    router.replace("/(auth)/welcome");
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.root}>
        <ScrollView contentContainerStyle={styles.content}>
          <Eyebrow>{BRAND.name}</Eyebrow>
          <Title style={styles.title}>Delete your account</Title>
          <Body>
            Deleting your account permanently removes your profile, your answers, what Essense has learned about you, and any date in progress. Reports made for safety may be kept without your account details.
          </Body>
          <Heading style={styles.h}>In the app</Heading>
          <Body>Open Essense, tap You, then Delete account.</Body>
          <Heading style={styles.h}>Here</Heading>
          {session ? (
            <Button label="Delete my account" variant="danger" loading={busy} onPress={remove} style={styles.btn} />
          ) : (
            <Button label="Sign in to delete" variant="secondary" onPress={() => router.push("/(auth)/sign-in")} style={styles.btn} />
          )}
          <Heading style={styles.h}>By email</Heading>
          <Body>Email {BRAND.supportEmail} from the address on your account and we'll delete it within 7 days.</Body>
          <Button label="Email us" variant="ghost" onPress={() => Linking.openURL(`mailto:${BRAND.supportEmail}?subject=Delete%20my%20account`)} style={styles.btn} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 24, maxWidth: 640, width: "100%", alignSelf: "center" },
  title: { marginTop: 6, marginBottom: 12 },
  h: { marginTop: 24, marginBottom: 6 },
  btn: { marginTop: 12 },
});
