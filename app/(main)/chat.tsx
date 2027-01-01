import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import { notify } from "@/lib/notify";
import { chatList, chatSend, type ChatData } from "@/lib/home";
import { Body, Eyebrow, Small } from "@/components/ui";

// The 24-hour chat after a date both people want to repeat. It's for
// swapping numbers, so it's deliberately simple, and it closes by itself.
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<ChatData | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const r = await chatList(id);
    if (r.ok) setData(r.data);
  }, [id]);

  useEffect(() => {
    void load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function send() {
    const body = text.trim();
    if (!body || !id) return;
    setSending(true);
    const r = await chatSend(id, body);
    setSending(false);
    if (!r.ok) return notify("Couldn't send", r.message);
    haptic.tap();
    setText("");
    setData(r.data);
  }

  const hoursLeft = data ? Math.max(0, Math.round((new Date(data.closes_at).getTime() - Date.now()) / 3600000)) : null;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <View style={styles.head}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/(main)/home"))} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={theme.colors.accent} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Eyebrow>Round two</Eyebrow>
            <Small>{data?.open ? `Closes in ${hoursLeft} h. Swap numbers and take it from here.` : "This chat has closed."}</Small>
          </View>
          <Pressable onPress={() => router.push("/(main)/safety")} hitSlop={12} accessibilityRole="button" accessibilityLabel="Safety">
            <Ionicons name="shield-checkmark-outline" size={22} color={theme.colors.accent} />
          </Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <FlatList
            ref={list}
            data={data?.messages ?? []}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={
              <Body center style={styles.empty}>
                Say hi, and share a number or handle when you're ready. Keep addresses to yourself for now.
              </Body>
            }
            renderItem={({ item }) => (
              <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
                <Body tone={item.mine ? "night" : "ink"} style={styles.bubbleText}>
                  {item.body}
                </Body>
              </View>
            )}
          />
          {data?.open ? (
            <View style={styles.inputBar}>
              <TextInput
                style={styles.input}
                placeholder="Message"
                placeholderTextColor={theme.colors.textMuted}
                value={text}
                onChangeText={setText}
                multiline
                maxLength={1000}
              />
              <Pressable
                style={[styles.send, (!text.trim() || sending) && { opacity: 0.4 }]}
                disabled={!text.trim() || sending}
                onPress={send}
                accessibilityRole="button"
                accessibilityLabel="Send"
              >
                <Ionicons name="arrow-up" size={20} color="#fff" />
              </Pressable>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  list: { padding: 16, gap: 8, flexGrow: 1 },
  empty: { marginTop: 40, paddingHorizontal: 24 },
  bubble: { maxWidth: "80%", borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14 },
  mine: { alignSelf: "flex-end", backgroundColor: theme.colors.accent, borderBottomRightRadius: 6 },
  theirs: { alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: theme.colors.border, borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 15, lineHeight: 21 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  input: { flex: 1, maxHeight: 120, backgroundColor: "#FFFFFF", borderRadius: 22, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: theme.fonts.body, fontSize: 16, color: theme.colors.textPrimary },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.accent, alignItems: "center", justifyContent: "center" },
});
