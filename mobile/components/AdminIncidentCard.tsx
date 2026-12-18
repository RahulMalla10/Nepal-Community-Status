import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/Colors";
import type { AdminIncident } from "@/lib/api";

export default function AdminIncidentCard({
  incident,
}: {
  incident: AdminIncident;
}) {
  const status =
    incident.moderation_status === "pending"
      ? "Pending review"
      : incident.moderation_status === "verified"
        ? "Verified"
        : "Resolved";

  return (
    <Link
      href={{
        pathname: "/admin/reports/[incidentId]",
        params: { incidentId: incident.id },
      }}
      asChild
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Review ${incident.title}, ${status}`}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <Text style={styles.category}>{incident.category.toUpperCase()}</Text>
          <View
            style={[
              styles.statusBadge,
              incident.moderation_status === "pending" && styles.pendingBadge,
              incident.moderation_status === "verified" && styles.verifiedBadge,
              incident.moderation_status === "resolved" && styles.resolvedBadge,
            ]}
          >
            <Text style={styles.statusText}>{status}</Text>
          </View>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {incident.title}
        </Text>
        <View style={styles.footer}>
          <Ionicons name="location-outline" size={14} color={colors.muted} />
          <Text style={styles.location} numberOfLines={1}>
            {incident.locality}, Ward {incident.ward}, {incident.district}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.78,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  category: {
    color: colors.brandDark,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 20,
  },
  pendingBadge: {
    backgroundColor: "#FFF2DD",
  },
  verifiedBadge: {
    backgroundColor: colors.brandSoft,
  },
  resolvedBadge: {
    backgroundColor: colors.neutralSoft,
  },
  statusText: {
    color: colors.ink,
    fontSize: 9,
    fontWeight: "800",
  },
  title: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "800",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  location: {
    flex: 1,
    color: colors.muted,
    fontSize: 10,
  },
});
