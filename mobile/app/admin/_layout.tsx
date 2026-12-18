import { Ionicons } from "@expo/vector-icons";
import { Stack } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/constants/Colors";
import { useAuth } from "@/providers/AuthProvider";

export default function AdminLayout() {
  const { ready, user } = useAuth();

  if (!ready) {
    return (
      <SafeAreaView style={styles.state} edges={["top"]}>
        <ActivityIndicator color={colors.brand} />
        <Text style={styles.body}>Checking administrator access...</Text>
      </SafeAreaView>
    );
  }

  if (user?.role !== "admin") {
    return (
      <SafeAreaView style={styles.state} edges={["top"]}>
        <Ionicons
          name="shield-outline"
          size={30}
          color={colors.brand}
        />
        <Text style={styles.title}>Administrator access required</Text>
        <Text style={styles.body}>
          Sign in with an administrator account. The server verifies
          authorization for every admin request.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
    </Stack>
  );
}

const styles = StyleSheet.create({
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 28,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  body: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
});
