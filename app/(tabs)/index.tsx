import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatList, ChatScreen, FindPeople, type ChatTarget } from "@/components/app/chat";
import {
  APP_TITLE,
  ConnectionError,
  LoginScreen,
  ProfileForm,
  ProfileSetupScreen,
  Splash,
  hasPrivacyUrl,
  openPrivacyPolicy,
} from "@/components/app/auth-screens";
import { Avatar, C, ErrorLine, Mark, confirmAction, friendlyError, rtlText } from "@/components/app/ui";
import * as Api from "@/lib/_core/api";
import * as Auth from "@/lib/_core/auth";
import { trpc } from "@/lib/trpc";

type Tab = "chats" | "find" | "settings";
type Me = NonNullable<ReturnType<typeof trpc.auth.me.useQuery>["data"]>;

export default function HomeScreen() {
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });

  // After the OAuth deep link returns to this screen, re-check the session.
  useFocusEffect(
    useCallback(() => {
      void utils.auth.me.invalidate();
    }, [utils]),
  );

  const clearSession = useCallback(async () => {
    await Auth.removeSessionToken();
    await Auth.clearUserInfo();
    utils.auth.me.setData(undefined, null);
  }, [utils]);

  const logout = useCallback(async () => {
    try {
      await Api.logout();
    } catch {
      // The local session is cleared even if the server cannot be reached.
    }
    await clearSession();
  }, [clearSession]);

  if (me.isLoading) return <Splash />;
  if (me.isError && !me.data) return <ConnectionError message={friendlyError(me.error)} onRetry={() => me.refetch()} />;
  if (!me.data) return <LoginScreen />;
  if (!me.data.username) {
    return (
      <ProfileSetupScreen
        defaultName={me.data.name ?? ""}
        email={me.data.email}
        onDone={() => void utils.auth.me.invalidate()}
      />
    );
  }
  return <MainApp user={me.data} onLogout={logout} onAccountDeleted={clearSession} />;
}

function MainApp({
  user,
  onLogout,
  onAccountDeleted,
}: {
  user: Me;
  onLogout: () => Promise<void>;
  onAccountDeleted: () => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("chats");
  const [active, setActive] = useState<ChatTarget | null>(null);
  const utils = trpc.useUtils();

  const openChat = (target: ChatTarget) => {
    setActive(target);
    void utils.conversations.list.invalidate();
  };

  if (active) {
    return (
      <ChatScreen
        target={active}
        meId={user.id}
        onBack={() => {
          setActive(null);
          setTab("chats");
          void utils.conversations.list.invalidate();
        }}
      />
    );
  }

  const username = user.username ?? "";
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.appHeader}>
        <Mark size={40} />
        <View>
          <Text style={styles.appTitle}>أبو يمن بلس</Text>
          <Text style={styles.appTag}>مراسلتكم أقرب</Text>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        {tab === "chats" ? <ChatList onOpen={openChat} onFind={() => setTab("find")} /> : null}
        {tab === "find" ? <FindPeople myUsername={username} onOpen={openChat} /> : null}
        {tab === "settings" ? <SettingsTab user={user} onLogout={onLogout} onAccountDeleted={onAccountDeleted} /> : null}
      </View>

      <View style={styles.bottomNav}>
        {(
          [
            ["chats", "chatbubbles-outline", "المحادثات"],
            ["find", "person-add-outline", "محادثة جديدة"],
            ["settings", "settings-outline", "الإعدادات"],
          ] as [Tab, keyof typeof Ionicons.glyphMap, string][]
        ).map(([key, icon, label]) => (
          <Pressable key={key} onPress={() => setTab(key)} style={styles.navItem}>
            <Ionicons name={icon} size={22} color={tab === key ? C.brand : C.muted} />
            <Text style={[styles.navText, tab === key && { color: C.brand, fontWeight: "800" }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

function SettingsTab({
  user,
  onLogout,
  onAccountDeleted,
}: {
  user: Me;
  onLogout: () => Promise<void>;
  onAccountDeleted: () => Promise<void>;
}) {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const deleteAccount = trpc.profile.deleteAccount.useMutation();
  const displayName = user.name ?? user.username ?? "مستخدم";

  const confirmLogout = async () => {
    if (await confirmAction("تسجيل الخروج", "هل تريد الخروج من حسابك على هذا الجهاز؟", "خروج")) {
      await onLogout();
    }
  };

  const confirmDelete = async () => {
    const ok = await confirmAction(
      "حذف الحساب نهائيًا",
      "سيُحذف حسابك وكل محادثاتك ورسائلك من الخادم، ولا يمكن التراجع عن ذلك.",
      "حذف نهائي",
    );
    if (!ok) return;
    setError("");
    try {
      await deleteAccount.mutateAsync({ confirm: "DELETE" });
      await onAccountDeleted();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <Text style={styles.sectionTitle}>الإعدادات</Text>
      <View style={styles.profileCard}>
        <Avatar id={user.id} name={displayName} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.profileName, rtlText]}>{displayName}</Text>
          <Text style={[styles.profileSub, { textAlign: "right" }]}>@{user.username}</Text>
          {user.email ? <Text style={[styles.profileSub, { textAlign: "right" }]}>{user.email}</Text> : null}
        </View>
      </View>

      {editing ? (
        <View style={styles.editCard}>
          <ProfileForm
            initialName={user.name ?? ""}
            initialUsername={user.username ?? ""}
            initialPhone={user.phone ?? ""}
            submitLabel="حفظ التغييرات"
            onDone={() => {
              setEditing(false);
              void utils.auth.me.invalidate();
            }}
            onCancel={() => setEditing(false)}
          />
        </View>
      ) : (
        <Pressable style={styles.settingRow} onPress={() => setEditing(true)}>
          <View style={styles.settingIcon}>
            <Ionicons name="create-outline" size={20} color={C.brand} />
          </View>
          <Text style={[styles.settingTitle, rtlText]}>تعديل الملف الشخصي</Text>
          <Ionicons name="chevron-back" size={18} color={C.muted} />
        </Pressable>
      )}

      {hasPrivacyUrl ? (
        <Pressable style={styles.settingRow} onPress={openPrivacyPolicy}>
          <View style={styles.settingIcon}>
            <Ionicons name="document-text-outline" size={20} color={C.brand} />
          </View>
          <Text style={[styles.settingTitle, rtlText]}>سياسة الخصوصية</Text>
          <Ionicons name="chevron-back" size={18} color={C.muted} />
        </Pressable>
      ) : null}

      <View style={styles.noteCard}>
        <Ionicons name="shield-checkmark-outline" size={20} color={C.brand} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.noteTitle, rtlText]}>كيف تُحفظ رسائلك</Text>
          <Text style={[styles.noteBody, rtlText]}>
            تُنقل الرسائل عبر اتصال مشفّر (HTTPS) وتُحفظ على خادم التطبيق مرتبطة بحسابك. التشفير الطرفي بين الأطراف غير مفعّل حاليًا.
          </Text>
        </View>
      </View>

      <ErrorLine message={error} />

      <Pressable style={styles.logoutButton} onPress={confirmLogout}>
        <Ionicons name="log-out-outline" size={19} color={C.danger} />
        <Text style={styles.logoutText}>تسجيل الخروج</Text>
      </Pressable>
      <Pressable style={styles.deleteButton} onPress={confirmDelete} disabled={deleteAccount.isPending}>
        <Text style={styles.deleteText}>حذف الحساب نهائيًا</Text>
      </Pressable>

      <Text style={styles.version}>
        {APP_TITLE} · الإصدار {Constants.expoConfig?.version ?? "1.0.0"}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.canvas },
  appHeader: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  appTitle: { fontSize: 18, fontWeight: "900", color: C.ink, textAlign: "right" },
  appTag: { fontSize: 12, color: C.muted, textAlign: "right" },
  pageContent: { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: C.ink, textAlign: "right", marginBottom: 12 },
  profileCard: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 12,
  },
  profileName: { fontSize: 18, fontWeight: "800", color: C.ink },
  profileSub: { fontSize: 13, color: C.muted, marginTop: 2 },
  editCard: { padding: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, marginBottom: 12 },
  settingRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 10,
  },
  settingIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.pale, alignItems: "center", justifyContent: "center" },
  settingTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: C.ink },
  noteCard: { flexDirection: "row-reverse", gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.pale, marginTop: 6 },
  noteTitle: { fontWeight: "800", color: C.ink, fontSize: 14 },
  noteBody: { color: C.ink, fontSize: 13, lineHeight: 20, marginTop: 2 },
  logoutButton: {
    marginTop: 18,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6C9C8",
    backgroundColor: C.white,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: { color: C.danger, fontWeight: "800", fontSize: 15 },
  deleteButton: { marginTop: 10, minHeight: 44, alignItems: "center", justifyContent: "center" },
  deleteText: { color: C.danger, fontSize: 13, textDecorationLine: "underline" },
  version: { marginTop: 14, textAlign: "center", color: C.muted, fontSize: 12 },
  bottomNav: {
    flexDirection: "row-reverse",
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.line,
    paddingVertical: 6,
  },
  navItem: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 4 },
  navText: { fontSize: 11, color: C.muted },
});
