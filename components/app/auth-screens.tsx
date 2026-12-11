import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { APP_ID, OAUTH_PORTAL_URL, getApiBaseUrl, startOAuthLogin } from "@/constants/oauth";
import { trpc } from "@/lib/trpc";
import { PHONE_REGEX, USERNAME_HELP, USERNAME_REGEX, normalizeUsername } from "@/shared/validation";
import { C, ErrorLine, Mark, friendlyError, rtlText } from "./ui";

export const APP_TITLE = "واتساب أبو يمن بلس";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const PRIVACY_URL = extra.privacyUrl ?? "";

export function openPrivacyPolicy() {
  if (PRIVACY_URL) void Linking.openURL(PRIVACY_URL);
}
export const hasPrivacyUrl = Boolean(PRIVACY_URL);

export function Splash() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Mark size={84} />
        <ActivityIndicator color={C.brand} style={{ marginTop: 22 }} />
      </View>
    </SafeAreaView>
  );
}

export function ConnectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const apiBase = getApiBaseUrl();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={46} color={C.muted} />
        <Text style={[styles.cardTitle, { marginTop: 14 }]}>تعذر الاتصال بالخادم</Text>
        <Text style={[styles.cardSubtitle, { textAlign: "center" }]}>{message}</Text>
        {!apiBase ? (
          <Text style={[styles.helper, { textAlign: "center" }]}>
            عنوان الخادم غير مضبوط في هذه النسخة. راجع ملف SETUP-AR.md (قيمة apiBaseUrl).
          </Text>
        ) : null}
        <Pressable onPress={onRetry} style={[styles.primaryButton, { alignSelf: "stretch", marginHorizontal: 24 }]}>
          <Text style={styles.primaryButtonText}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function LoginScreen() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const configured = Boolean(OAUTH_PORTAL_URL && APP_ID);

  const onLogin = async () => {
    setError("");
    setBusy(true);
    try {
      await startOAuthLogin();
    } catch {
      setError("إعدادات تسجيل الدخول غير مكتملة في هذه النسخة. راجع ملف SETUP-AR.md.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
        <View style={styles.authTop}>
          <Mark size={84} />
          <Text style={styles.brandTitle}>{APP_TITLE}</Text>
          <Text style={styles.brandSubtitle}>قريبون، أينما كنتم</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>ابدأ محادثاتك</Text>
          <Text style={[styles.cardSubtitle, rtlText]}>
            سجّل الدخول بحساب Google أو ببريدك الإلكتروني. إن لم يكن لديك حساب فسيُنشأ تلقائيًا ويُتحقق من بريدك.
          </Text>
          <Pressable onPress={onLogin} disabled={busy} style={[styles.primaryButton, busy && { opacity: 0.7 }]}>
            {busy ? <ActivityIndicator color="white" /> : <Text style={styles.primaryButtonText}>تسجيل الدخول / إنشاء حساب</Text>}
          </Pressable>
          {!configured ? (
            <ErrorLine message="ربط الدخول غير مضبوط بعد (معرّف التطبيق أو بوابة الدخول ناقصان)." />
          ) : null}
          <ErrorLine message={error} />
        </View>
        <Text style={[styles.legal, rtlText]}>
          بمتابعتك فإنك توافق على معالجة بياناتك لتشغيل المراسلة.
          {hasPrivacyUrl ? " " : ""}
        </Text>
        {hasPrivacyUrl ? (
          <Pressable onPress={openPrivacyPolicy}>
            <Text style={styles.link}>سياسة الخصوصية</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

type ProfileFormProps = {
  initialName: string;
  initialUsername: string;
  initialPhone: string;
  submitLabel: string;
  onDone: () => void;
  onCancel?: () => void;
};

export function ProfileForm({ initialName, initialUsername, initialPhone, submitLabel, onDone, onCancel }: ProfileFormProps) {
  const [name, setName] = useState(initialName);
  const [username, setUsername] = useState(initialUsername);
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState("");
  const update = trpc.profile.update.useMutation();

  const submit = async () => {
    setError("");
    const cleanName = name.trim();
    const cleanUsername = normalizeUsername(username);
    const cleanPhone = phone.trim();
    if (!cleanName) return setError("اكتب اسمك الذي سيظهر للآخرين");
    if (!USERNAME_REGEX.test(cleanUsername)) return setError(USERNAME_HELP);
    if (!PHONE_REGEX.test(cleanPhone)) return setError("صيغة رقم الهاتف غير صحيحة");
    try {
      await update.mutateAsync({ name: cleanName, username: cleanUsername, phone: cleanPhone });
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <View>
      <Text style={[styles.inputLabel, rtlText]}>الاسم الظاهر</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="مثال: أمينة العريقي"
        placeholderTextColor="#9AA9A3"
        maxLength={60}
        style={[styles.input, rtlText]}
      />
      <Text style={[styles.inputLabel, rtlText]}>اسم المستخدم (للبحث عنك)</Text>
      <TextInput
        value={username}
        onChangeText={setUsername}
        placeholder="username"
        placeholderTextColor="#9AA9A3"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={25}
        style={[styles.input, { textAlign: "left", writingDirection: "ltr" }]}
      />
      <Text style={[styles.helper, rtlText]}>{USERNAME_HELP}. سيستخدمه أصدقاؤك للعثور عليك.</Text>
      <Text style={[styles.inputLabel, rtlText]}>رقم الهاتف (اختياري)</Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        placeholder="+967 7xx xxx xxx"
        placeholderTextColor="#9AA9A3"
        keyboardType="phone-pad"
        maxLength={24}
        style={[styles.input, { textAlign: "left", writingDirection: "ltr" }]}
      />
      <Text style={[styles.helper, rtlText]}>
        يُحفظ في ملفك فقط ولا يُستخدم للبحث، وهو غير موثّق عبر رسالة SMS.
      </Text>
      <ErrorLine message={error} />
      <Pressable onPress={submit} disabled={update.isPending} style={[styles.primaryButton, update.isPending && { opacity: 0.7 }]}>
        {update.isPending ? <ActivityIndicator color="white" /> : <Text style={styles.primaryButtonText}>{submitLabel}</Text>}
      </Pressable>
      {onCancel ? (
        <Pressable onPress={onCancel} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>إلغاء</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProfileSetupScreen({
  defaultName,
  email,
  onDone,
}: {
  defaultName: string;
  email: string | null;
  onDone: () => void;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
        <View style={styles.authTop}>
          <Mark size={64} />
          <Text style={styles.brandTitle}>أكمل ملفك</Text>
          {email ? <Text style={styles.brandSubtitle}>{email}</Text> : null}
        </View>
        <View style={styles.card}>
          <ProfileForm
            initialName={defaultName}
            initialUsername=""
            initialPhone=""
            submitLabel="حفظ والمتابعة"
            onDone={onDone}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  authScroll: { flexGrow: 1, padding: 20, justifyContent: "center" },
  authTop: { alignItems: "center", marginBottom: 22 },
  brandTitle: { marginTop: 14, fontSize: 24, fontWeight: "900", color: C.ink },
  brandSubtitle: { marginTop: 4, color: C.muted, fontSize: 14 },
  card: { backgroundColor: C.white, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: C.line },
  cardTitle: { fontSize: 20, fontWeight: "800", color: C.ink, textAlign: "right" },
  cardSubtitle: { color: C.muted, fontSize: 14, lineHeight: 22, marginTop: 6, marginBottom: 18 },
  inputLabel: { color: C.ink, fontWeight: "700", fontSize: 13, marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.canvas,
    borderRadius: 14,
    minHeight: 50,
    paddingHorizontal: 14,
    fontSize: 15,
    color: C.ink,
  },
  helper: { color: C.muted, fontSize: 12, marginTop: 6, lineHeight: 18 },
  primaryButton: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: C.brand,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  primaryButtonText: { color: "white", fontWeight: "800", fontSize: 15 },
  secondaryButton: { marginTop: 10, minHeight: 46, alignItems: "center", justifyContent: "center" },
  secondaryButtonText: { color: C.muted, fontWeight: "700", fontSize: 14 },
  legal: { marginTop: 18, color: C.muted, fontSize: 12, lineHeight: 18 },
  link: { marginTop: 8, color: C.brand, fontWeight: "700", fontSize: 13, textAlign: "right" },
});
