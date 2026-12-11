import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { trpc } from "@/lib/trpc";
import { USERNAME_REGEX, normalizeUsername } from "@/shared/validation";
import { Avatar, C, ErrorLine, formatListTime, formatMessageTime, friendlyError, rtlText } from "./ui";

export type ChatTarget = { conversationId: number; other: { id: number; name: string; username: string | null } };

export function ChatList({ onOpen, onFind }: { onOpen: (target: ChatTarget) => void; onFind: () => void }) {
  const list = trpc.conversations.list.useQuery(undefined, { refetchInterval: 5000 });

  if (list.isLoading) {
    return (
      <View style={styles.centerFill}>
        <ActivityIndicator color={C.brand} />
      </View>
    );
  }
  if (list.isError) {
    return (
      <View style={styles.centerFill}>
        <ErrorLine message={friendlyError(list.error)} />
        <Pressable onPress={() => list.refetch()} style={styles.pillButton}>
          <Text style={styles.pillButtonText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }
  const rows = list.data ?? [];
  if (rows.length === 0) {
    return (
      <View style={styles.centerFill}>
        <Ionicons name="chatbubbles-outline" size={48} color={C.muted} />
        <Text style={[styles.emptyTitle]}>لا توجد محادثات بعد</Text>
        <Text style={[styles.emptyBody, rtlText, { textAlign: "center" }]}>ابحث عن صديقك باسم المستخدم لتبدأ أول محادثة.</Text>
        <Pressable onPress={onFind} style={styles.pillButton}>
          <Text style={styles.pillButtonText}>بحث عن صديق</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      {rows.map((row) => (
        <Pressable
          key={row.id}
          onPress={() => onOpen({ conversationId: row.id, other: row.other })}
          style={styles.chatRow}
        >
          <Avatar id={row.other.id} name={row.other.name} />
          <View style={styles.rowBody}>
            <View style={styles.rowTop}>
              <Text numberOfLines={1} style={styles.rowName}>
                {row.other.name}
              </Text>
              <Text style={styles.rowTime}>{formatListTime(row.updatedAt)}</Text>
            </View>
            <View style={styles.rowTop}>
              <Text numberOfLines={1} style={[styles.rowPreview, rtlText]}>
                {row.lastMessage ?? "ابدأ المحادثة برسالة"}
              </Text>
              {row.unread > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{row.unread > 99 ? "99+" : row.unread}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function FindPeople({ myUsername, onOpen }: { myUsername: string; onOpen: (target: ChatTarget) => void }) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const find = trpc.people.find.useMutation();
  const open = trpc.conversations.open.useMutation();
  const [result, setResult] = useState<{ id: number; name: string; username: string | null; isSelf: boolean } | null>(null);

  const search = async () => {
    setError("");
    setNotFound(false);
    setResult(null);
    const username = normalizeUsername(query);
    if (!USERNAME_REGEX.test(username)) {
      setError("اكتب اسم المستخدم كاملًا كما أخبرك به صديقك");
      return;
    }
    try {
      const found = await find.mutateAsync({ username });
      if (!found) setNotFound(true);
      else setResult(found);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const start = async () => {
    if (!result) return;
    setError("");
    try {
      const opened = await open.mutateAsync({ userId: result.id });
      onOpen({ conversationId: opened.conversationId, other: opened.other });
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <Text style={styles.sectionTitle}>محادثة جديدة</Text>
      <Text style={[styles.emptyBody, rtlText]}>اكتب اسم المستخدم الكامل لصديقك. لا يمكن تصفح قائمة المستخدمين حفاظًا على خصوصية الجميع.</Text>
      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="@username"
          placeholderTextColor="#93A39D"
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={search}
          style={styles.searchInput}
        />
        <Pressable onPress={search} disabled={find.isPending} style={styles.searchButton}>
          {find.isPending ? <ActivityIndicator color="white" /> : <Ionicons name="search" size={20} color="white" />}
        </Pressable>
      </View>
      <ErrorLine message={error} />
      {notFound ? <Text style={[styles.emptyBody, rtlText]}>لا يوجد مستخدم بهذا الاسم.</Text> : null}
      {result ? (
        <View style={styles.resultCard}>
          <Avatar id={result.id} name={result.name} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowName, rtlText]}>{result.name}</Text>
            <Text style={[styles.rowTime, { textAlign: "right" }]}>@{result.username}</Text>
          </View>
          {result.isSelf ? (
            <Text style={styles.rowTime}>هذا أنت</Text>
          ) : (
            <Pressable onPress={start} disabled={open.isPending} style={styles.pillButton}>
              {open.isPending ? <ActivityIndicator color="white" /> : <Text style={styles.pillButtonText}>بدء محادثة</Text>}
            </Pressable>
          )}
        </View>
      ) : null}
      <View style={styles.shareCard}>
        <Ionicons name="share-social-outline" size={20} color={C.brand} />
        <Text style={[styles.shareText, rtlText]}>
          اسم المستخدم الخاص بك: <Text style={{ fontWeight: "800" }}>@{myUsername}</Text>. شاركه مع أصدقائك ليجدوك.
        </Text>
      </View>
    </ScrollView>
  );
}

export function ChatScreen({ target, meId, onBack }: { target: ChatTarget; meId: number; onBack: () => void }) {
  const utils = trpc.useUtils();
  const scroller = useRef<ScrollView>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const messages = trpc.messages.list.useQuery({ conversationId: target.conversationId }, { refetchInterval: 3000 });
  const send = trpc.messages.send.useMutation();
  const markRead = trpc.messages.markRead.useMutation();

  const items = messages.data ?? [];
  const lastId = items.length ? items[items.length - 1].id : 0;
  const lastFromOther = items.length ? items[items.length - 1].senderId !== meId : false;

  // Mark the conversation as read whenever a new message from the other person is on screen.
  useEffect(() => {
    if (lastId && lastFromOther) {
      markRead.mutate(
        { conversationId: target.conversationId },
        { onSuccess: () => void utils.conversations.list.invalidate() },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, lastFromOther, target.conversationId]);

  const submit = async () => {
    const body = draft.trim();
    if (!body || send.isPending) return;
    setError("");
    try {
      await send.mutateAsync({ conversationId: target.conversationId, body });
      setDraft("");
      await utils.messages.list.invalidate({ conversationId: target.conversationId });
      void utils.conversations.list.invalidate();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.chatHeader}>
        <Pressable onPress={onBack} style={styles.headerIcon}>
          <Ionicons name="arrow-forward" size={23} color={C.ink} />
        </Pressable>
        <Avatar id={target.other.id} name={target.other.name} size={42} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.rowName, rtlText]}>
            {target.other.name}
          </Text>
          {target.other.username ? <Text style={[styles.rowTime, { textAlign: "right" }]}>@{target.other.username}</Text> : null}
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          ref={scroller}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        >
          {messages.isLoading ? <ActivityIndicator color={C.brand} /> : null}
          {messages.isError ? <ErrorLine message={friendlyError(messages.error)} /> : null}
          {!messages.isLoading && items.length === 0 ? (
            <Text style={[styles.emptyBody, { textAlign: "center" }]}>ابدأ المحادثة برسالة جديدة</Text>
          ) : null}
          {items.map((message) => {
            const mine = message.senderId === meId;
            return (
              <View key={message.id} style={[styles.bubble, mine ? styles.myBubble : styles.theirBubble]}>
                <Text style={[styles.bubbleText, rtlText]}>{message.body}</Text>
                <Text style={styles.bubbleTime}>{formatMessageTime(message.createdAt)}</Text>
              </View>
            );
          })}
        </ScrollView>
        {error ? (
          <View style={{ paddingHorizontal: 16 }}>
            <ErrorLine message={error} />
          </View>
        ) : null}
        <View style={styles.composerRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="اكتب رسالة"
            placeholderTextColor="#93A39D"
            style={[styles.composerInput, rtlText]}
            multiline
            maxLength={4000}
          />
          <Pressable
            style={[styles.sendButton, (!draft.trim() || send.isPending) && styles.sendButtonIdle]}
            onPress={submit}
            disabled={!draft.trim() || send.isPending}
          >
            {send.isPending ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="send" size={17} color="white" />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.canvas },
  centerFill: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  pageContent: { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: C.ink, textAlign: "right", marginBottom: 6 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: C.ink },
  emptyBody: { color: C.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  pillButton: {
    marginTop: 12,
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    backgroundColor: C.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  pillButtonText: { color: "white", fontWeight: "800", fontSize: 14 },
  chatRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowName: { flex: 1, fontSize: 16, fontWeight: "800", color: C.ink },
  rowTime: { fontSize: 12, color: C.muted },
  rowPreview: { flex: 1, fontSize: 13, color: C.muted },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.brand, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  badgeText: { color: "white", fontSize: 12, fontWeight: "800" },
  searchRow: { flexDirection: "row-reverse", gap: 8, marginTop: 14 },
  searchInput: {
    flex: 1,
    minHeight: 50,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    color: C.ink,
    textAlign: "left",
    writingDirection: "ltr",
  },
  searchButton: { width: 50, height: 50, borderRadius: 14, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" },
  resultCard: {
    marginTop: 16,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
  },
  shareCard: {
    marginTop: 22,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: C.pale,
  },
  shareText: { flex: 1, color: C.ink, fontSize: 13, lineHeight: 20 },
  chatHeader: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  headerIcon: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  messageList: { padding: 14, gap: 8, flexGrow: 1 },
  bubble: { maxWidth: "82%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  myBubble: { alignSelf: "flex-start", backgroundColor: "#D7ECE3", borderBottomLeftRadius: 4 },
  theirBubble: { alignSelf: "flex-end", backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderBottomRightRadius: 4 },
  bubbleText: { color: C.ink, fontSize: 15, lineHeight: 22 },
  bubbleTime: { marginTop: 2, color: C.muted, fontSize: 11, textAlign: "left" },
  composerRow: {
    flexDirection: "row-reverse",
    alignItems: "flex-end",
    gap: 8,
    padding: 10,
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    backgroundColor: C.canvas,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: C.ink,
  },
  sendButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" },
  sendButtonIdle: { backgroundColor: "#A9C6BD" },
});
