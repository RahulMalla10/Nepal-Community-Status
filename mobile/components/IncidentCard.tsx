import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/Colors";
import {
  formatCategory,
  formatIncidentStatus,
  type Incident,
} from "@/lib/api";

type Props = {
  incident: Incident;
};

export default function IncidentCard({ incident }: Props) {
  const status = formatIncidentStatus(incident.moderation_status);
  const statusStyle =
    incident.moderation_status === "resolved"
      ? styles.resolvedBadge
      : incident.moderation_status === "verified"
        ? styles.verifiedBadge
        : styles.communityBadge;

  return (
    <Link href={`/incidents/${incident.id}`} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${incident.title}, ${status}, ${incident.district}`}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <View style={styles.category}>
            <Ionicons
              name="alert-circle-outline"
              size={15}
              color={colors.brand}
            />
            <Text style={styles.categoryText}>
              {formatCategory(incident.category)}
            </Text>
          </View>
          <View style={[styles.badge, statusStyle]}>
            <Text style={styles.badgeText}>{status}</Text>
          </View>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {incident.title}
        </Text>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={15} color={colors.muted} />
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
    padding: 16,
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  categoryText: {
    color: colors.brandDark,
    fontSize: 12,
    fontWeight: "700",
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  verifiedBadge: {
    backgroundColor: colors.brandSoft,
  },
  resolvedBadge: {
    backgroundColor: colors.neutralSoft,
  },
  communityBadge: {
    backgroundColor: "#FFF4E4",
  },
  badgeText: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: "700",
  },
  title: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  location: {
    flex: 1,
    color: colors.muted,
    fontSize: 12,
  },
});
