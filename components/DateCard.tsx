import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { haptic } from "@/lib/haptics";
import { notify } from "@/lib/notify";
import { askPermission } from "@/lib/pushNotes";
import {
  cancelDate,
  checkIn,
  formatWhen,
  respondToDate,
  sendFeedback,
  shareOutfit,
  type DateView,
} from "@/lib/home";
import { Body, Button, Choice, Display, Em, Eyebrow, FadeIn, Field, Heading, Small, Title } from "@/components/ui";
import { NightBackdrop } from "@/components/ui/Screen";

const DECLINE_REASONS = [
  { value: "time", label: "The time doesn't work", emoji: "🗓️" },
  { value: "description", label: "Not feeling the description", emoji: "🤔" },
  { value: "not_ready", label: "Not up for a date right now", emoji: "🌙" },
  { value: "other", label: "Something else", emoji: "✍️" },
];

// The heart of the app: one proposed date, walked through every stage.
export function DateCard({ date, onChanged }: { date: DateView; onChanged: () => void }) {
  return (
    <View style={styles.card}>
      <NightBackdrop />
      <View style={styles.inner}>
        {date.phase === "proposed" && <Proposed date={date} onChanged={onChanged} />}
        {date.phase === "waiting" && <Waiting date={date} onChanged={onChanged} />}
        {(date.phase === "confirmed" || date.phase === "outfits") && <Confirmed date={date} onChanged={onChanged} />}
        {date.phase === "reveal" && <Reveal date={date} onChanged={onChanged} />}
        {date.phase === "after" && <After date={date} onChanged={onChanged} />}
        {date.phase === "chat" && <ChatInvite date={date} />}
      </View>
    </View>
  );
}

function Shared({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <View style={styles.sharedRow}>
      {items.slice(0, 4).map((s) => (
        <View key={s} style={styles.tag}>
          <Small tone="night">{s}</Small>
        </View>
      ))}
    </View>
  );
}

function When({ iso }: { iso: string }) {
  return (
    <View style={styles.whenRow}>
      <Small tone="gold" style={styles.whenLabel}>
        When
      </Small>
      <Body tone="night" style={styles.whenText}>
        {formatWhen(iso)}
      </Body>
    </View>
  );
}

function Proposed({ date, onChanged }: { date: DateView; onChanged: () => void }) {
  const [mode, setMode] = useState<"card" | "decline">("card");
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    const r = await respondToDate(date.id, true);
    setBusy(false);
    if (!r.ok) return notify("Couldn't send that", r.message);
    haptic.success();
    // The best moment to ask: they just said yes and will want to know when
    // it's confirmed, what to wear, and who they're meeting.
    await askPermission().catch(() => false);
    onChanged();
  }

  async function decline() {
    const label = DECLINE_REASONS.find((d) => d.value === reason)?.label ?? "";
    const text = reason === "other" ? other.trim() : label;
    if (!text) return;
    setBusy(true);
    const r = await respondToDate(date.id, false, text, reason === "time" ? "a different time" : undefined);
    setBusy(false);
    if (!r.ok) return notify("Couldn't send that", r.message);
    onChanged();
  }

  if (mode === "decline") {
    return (
      <FadeIn>
        <Eyebrow tone="gold">Not this one?</Eyebrow>
        <Title tone="night" style={styles.title}>
          Tell us why, so the next one fits better.
        </Title>
        <View style={styles.list}>
          {DECLINE_REASONS.map((d) => (
            <Choice key={d.value} night emoji={d.emoji} label={d.label} selected={reason === d.value} onPress={() => setReason(d.value)} />
          ))}
        </View>
        {reason === "other" && <Field night placeholder="In a few words…" value={other} onChangeText={setOther} style={{ marginTop: 10 }} />}
        {reason === "time" && (
          <Small tone="nightSoft" style={{ marginTop: 10 }}>
            We'll let them know the time was the problem, and look for one that works for you both.
          </Small>
        )}
        <View style={styles.actions}>
          <Button label="Pass on this date" variant="light" disabled={!reason || (reason === "other" && !other.trim())} loading={busy} onPress={decline} />
          <Button label="Actually, go back" variant="ghostNight" onPress={() => setMode("card")} />
        </View>
      </FadeIn>
    );
  }

  return (
    <FadeIn>
      <Eyebrow tone="gold">We found someone</Eyebrow>
      <Title tone="night" style={styles.title}>
        Here's who we think <Em style={{ color: theme.colors.gold }}>you'd like.</Em>
      </Title>
      <Body tone="night" style={styles.cardText}>
        “{date.card}”
      </Body>
      <Shared items={date.shared} />
      <When iso={date.starts_at} />
      <Small tone="gold" style={styles.note}>
        Answer by {formatWhen(new Date(new Date(date.starts_at).getTime() - 12 * 3600 * 1000).toISOString())}
      </Small>
      <Small tone="nightMuted" style={styles.note}>
        You'll get the place once you both say yes. Outfits 2 hours before, names 15 minutes before.
      </Small>
      <View style={styles.actions}>
        <Button label="I'm in" variant="gold" loading={busy} onPress={accept} />
        <Button label="Not this one" variant="ghostNight" onPress={() => setMode("decline")} style={styles.ghostNight} />
      </View>
    </FadeIn>
  );
}

function Waiting({ date }: { date: DateView; onChanged: () => void }) {
  return (
    <FadeIn>
      <Eyebrow tone="gold">You said yes</Eyebrow>
      <Title tone="night" style={styles.title}>
        Now we wait for them.
      </Title>
      <Body tone="nightSoft">We'll tell you the moment they answer. If they say yes, you'll get the place and everything you need.</Body>
      <When iso={date.starts_at} />
    </FadeIn>
  );
}

function Countdown({ iso }: { iso: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const mins = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const text = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m} min`;
  return (
    <Display tone="gold" style={styles.countdown}>
      {text}
    </Display>
  );
}

function Confirmed({ date, onChanged }: { date: DateView; onChanged: () => void }) {
  const [outfit, setOutfit] = useState(date.my_outfit ?? "");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  async function saveOutfit() {
    setBusy(true);
    const r = await shareOutfit(date.id, outfit.trim());
    setBusy(false);
    if (!r.ok) return notify("Couldn't share that", r.message);
    haptic.success();
    onChanged();
  }

  async function cancel() {
    setBusy(true);
    const r = await cancelDate(date.id, cancelReason.trim());
    setBusy(false);
    if (!r.ok) return notify("Couldn't cancel", r.message);
    onChanged();
  }

  return (
    <FadeIn>
      <Eyebrow tone="gold">It's a date</Eyebrow>
      <Countdown iso={date.starts_at} />
      <Body tone="nightSoft">until you meet.</Body>
      <When iso={date.starts_at} />
      {date.venue ? (
        <View style={styles.venue}>
          <Small tone="gold" style={styles.whenLabel}>
            Where
          </Small>
          <Heading tone="night">{date.venue.name}</Heading>
          <Small tone="nightSoft">
            {date.venue.address} · {date.venue.area}
          </Small>
        </View>
      ) : (
        <Small tone="nightSoft" style={styles.note}>
          We're picking a public spot you'll both like. You'll see it here soon.
        </Small>
      )}
      {date.look ? (
        <Body tone="night" style={styles.look}>
          {date.look}
        </Body>
      ) : null}

      {date.phase === "outfits" ? (
        <View style={styles.outfit}>
          <Heading tone="night">What are you wearing?</Heading>
          <Small tone="nightSoft">So they can spot you. Shared now that it's close.</Small>
          <Field night placeholder="Green jacket, white sneakers…" value={outfit} onChangeText={setOutfit} maxLength={160} />
          <Button label={date.my_outfit ? "Update" : "Share my outfit"} variant="gold" small disabled={!outfit.trim()} loading={busy} onPress={saveOutfit} />
          {date.their_outfit ? (
            <Body tone="night" style={styles.look}>
              They're wearing: {date.their_outfit}
            </Body>
          ) : (
            <Small tone="nightMuted">Their outfit shows here once they share it.</Small>
          )}
        </View>
      ) : (
        <Small tone="nightMuted" style={styles.note}>
          Outfits open 2 hours before. Names are revealed 15 minutes before.
        </Small>
      )}

      {cancelling ? (
        <View style={styles.outfit}>
          <Field night placeholder="Why can't you make it?" value={cancelReason} onChangeText={setCancelReason} />
          <Button label="Cancel the date" variant="light" small disabled={!cancelReason.trim()} loading={busy} onPress={cancel} />
          <Button label="Keep it" variant="ghostNight" small onPress={() => setCancelling(false)} />
        </View>
      ) : (
        <View style={styles.linkRow}>
          <Pressable onPress={() => router.push("/(main)/safety")} hitSlop={12} accessibilityRole="link">
            <Small tone="gold">Safety tools</Small>
          </Pressable>
          <Pressable onPress={() => setCancelling(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Can't make it? Cancel this date">
            <Small tone="nightMuted">Can't make it?</Small>
          </Pressable>
        </View>
      )}
    </FadeIn>
  );
}

function Reveal({ date, onChanged }: { date: DateView; onChanged: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    haptic.success();
    Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  async function doCheckIn() {
    setBusy(true);
    const r = await checkIn(date.id);
    setBusy(false);
    if (!r.ok) return notify("Couldn't check in", r.message);
    onChanged();
  }
  return (
    <View>
      <Eyebrow tone="gold">Almost time</Eyebrow>
      <Body tone="nightSoft" style={{ marginTop: 14 }}>
        Their name is
      </Body>
      <Animated.View style={{ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
        <Display tone="night" style={styles.name}>
          {date.their_name ?? "…"}
        </Display>
      </Animated.View>
      {date.their_outfit ? <Body tone="night">Look for: {date.their_outfit}</Body> : null}
      {date.venue ? (
        <Small tone="nightSoft" style={styles.note}>
          {date.venue.name} · {date.venue.address}
        </Small>
      ) : null}
      <View style={styles.actions}>
        {date.checked_in ? (
          <Small tone="gold" center>
            You're checked in. Have a great time.
          </Small>
        ) : (
          <Button label="I'm here" variant="gold" loading={busy} onPress={doCheckIn} />
        )}
        <Button label="Safety tools" variant="ghostNight" onPress={() => router.push("/(main)/safety")} style={styles.ghostNight} />
      </View>
    </View>
  );
}

function After({ date, onChanged }: { date: DateView; onChanged: () => void }) {
  const [went, setWent] = useState<string | null>(null);
  const [again, setAgain] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  if (date.feedback_given) {
    return (
      <FadeIn>
        <Eyebrow tone="gold">Thanks</Eyebrow>
        <Title tone="night" style={styles.title}>
          Noted. We'll take it from here.
        </Title>
        <Body tone="nightSoft">If you both want to see each other again, we'll open a chat so you can swap numbers.</Body>
      </FadeIn>
    );
  }
  async function send() {
    const wantsAgain = went === "no_show" ? false : again;
    if (!went || wantsAgain === null) return;
    setBusy(true);
    const r = await sendFeedback(date.id, went, wantsAgain);
    setBusy(false);
    if (!r.ok) return notify("Couldn't send that", r.message);
    haptic.success();
    onChanged();
  }
  return (
    <FadeIn>
      <Eyebrow tone="gold">How'd it go{date.their_name ? ` with ${date.their_name}` : ""}?</Eyebrow>
      <View style={styles.list}>
        {[
          { v: "great", l: "Really good", e: "✨" },
          { v: "fine", l: "Fine, no spark", e: "🙂" },
          { v: "not_for_me", l: "Not for me", e: "🙅" },
          { v: "no_show", l: "They didn't show", e: "⏳" },
        ].map((o) => (
          <Choice key={o.v} night emoji={o.e} label={o.l} selected={went === o.v} onPress={() => setWent(o.v)} />
        ))}
      </View>
      {went && went !== "no_show" ? (
        <>
          <Heading tone="night" style={{ marginTop: 20 }}>
            See them again?
          </Heading>
          <View style={styles.rowChoices}>
            <Choice night compact label="Yes" selected={again === true} onPress={() => setAgain(true)} />
            <Choice night compact label="No" selected={again === false} onPress={() => setAgain(false)} />
          </View>
        </>
      ) : null}
      <View style={styles.actions}>
        <Button
          label="Send"
          variant="gold"
          loading={busy}
          disabled={!went || (went !== "no_show" && again === null)}
          onPress={send}
        />
      </View>
    </FadeIn>
  );
}

function ChatInvite({ date }: { date: DateView }) {
  const hours = date.chat_closes_at ? Math.max(1, Math.round((new Date(date.chat_closes_at).getTime() - Date.now()) / 3600000)) : 24;
  return (
    <FadeIn>
      <Eyebrow tone="gold">It's mutual</Eyebrow>
      <Title tone="night" style={styles.title}>
        You and {date.their_name ?? "your date"} both want <Em style={{ color: theme.colors.gold }}>round two.</Em>
      </Title>
      <Body tone="nightSoft">A chat is open for the next {hours} hours so you can swap numbers and take it from here.</Body>
      <View style={styles.actions}>
        <Button label="Open chat" variant="gold" onPress={() => router.push({ pathname: "/(main)/chat", params: { id: date.id } })} />
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, overflow: "hidden", backgroundColor: theme.colors.nightDeep },
  inner: { padding: 24 },
  title: { marginTop: 10, marginBottom: 14, fontSize: 28, lineHeight: 34 },
  cardText: { fontFamily: theme.fonts.displayItalic, fontSize: 19, lineHeight: 29 },
  sharedRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 16 },
  tag: { borderRadius: 999, borderWidth: 1, borderColor: theme.colors.nightLine, paddingVertical: 5, paddingHorizontal: 12 },
  whenRow: { marginTop: 18, gap: 2 },
  whenLabel: { fontFamily: theme.fonts.bodySemi, letterSpacing: 1.4, textTransform: "uppercase", fontSize: 10 },
  whenText: { fontFamily: theme.fonts.bodySemi },
  note: { marginTop: 12 },
  actions: { marginTop: 22, gap: 8 },
  ghostNight: {},
  list: { marginTop: 16, gap: 8 },
  countdown: { fontSize: 56, lineHeight: 62, marginTop: 8, letterSpacing: -1.5 },
  venue: { marginTop: 18, gap: 4 },
  look: { marginTop: 14, fontFamily: theme.fonts.displayItalic },
  outfit: { marginTop: 20, gap: 10 },
  linkRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 22 },
  name: { fontSize: 56, lineHeight: 64, marginVertical: 6, letterSpacing: -1.5 },
  rowChoices: { flexDirection: "row", gap: 8, marginTop: 10 },
});
