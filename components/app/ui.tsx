import { Ionicons } from "@expo/vector-icons";
import { Alert, Image, Platform, StyleSheet, Text, View } from "react-native";

export const C = {
  ink: "#18372F",
  muted: "#70827C",
  brand: "#287A68",
  pale: "#E5F1EC",
  canvas: "#F7FAF8",
  white: "#FFFFFF",
  line: "#E7EEEA",
  gold: "#D8A74E",
  danger: "#A94442",
};

export const rtlText = { textAlign: "right", writingDirection: "rtl" } as const;

const AVATAR_COLORS = ["#DCEEE6", "#F4E9D5", "#E5E8F3", "#F1E1E1", "#E8EDDB"];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  return parts
    .slice(0, 2)
    .map((p) => Array.from(p)[0])
    .join("");
}

export function Avatar({ id, name, size = 52 }: { id: number; name: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: AVATAR_COLORS[id % AVATAR_COLORS.length],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: C.ink, fontWeight: "800", fontSize: Math.max(15, size * 0.3) }}>{initialsOf(name)}</Text>
    </View>
  );
}

export function Mark({ size = 58 }: { size?: number }) {
  return (
    <View style={[styles.markWrap, { width: size, height: size, borderRadius: size * 0.32 }]}>
      <Image
        source={require("../../assets/images/icon.png")}
        style={{ width: size, height: size, borderRadius: size * 0.32 }}
        resizeMode="cover"
      />
    </View>
  );
}

export function ErrorLine({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View style={styles.errorRow}>
      <Ionicons name="alert-circle-outline" size={16} color={C.danger} />
      <Text style={[styles.errorText, rtlText]}>{message}</Text>
    </View>
  );
}

/** Turns tRPC / network errors into a short Arabic message for the user. */
export function friendlyError(err: unknown): string {
  const message = (err as { message?: string } | null)?.message ?? "";
  try {
    const parsed = JSON.parse(message);
    if (Array.isArray(parsed) && parsed[0]?.message) return String(parsed[0].message);
  } catch {
    // not a JSON validation payload
  }
  if (/Failed to fetch|Network request failed|network/i.test(message)) {
    return "تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.";
  }
  return message || "حدث خطأ غير متوقع";
}

export function confirmAction(title: string, message: string, confirmLabel: string): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(typeof window !== "undefined" ? window.confirm(`${title}\n\n${message}`) : false);
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "إلغاء", style: "cancel", onPress: () => resolve(false) },
        { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function formatListTime(value: Date | string): string {
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("ar", { day: "numeric", month: "short" });
}

export function formatMessageTime(value: Date | string): string {
  return new Date(value).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" });
}

const styles = StyleSheet.create({
  markWrap: { overflow: "hidden", backgroundColor: C.pale, alignItems: "center", justifyContent: "center" },
  errorRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, marginTop: 10 },
  errorText: { flex: 1, color: C.danger, fontSize: 13 },
});
