import { Ionicons } from "@expo/vector-icons";
import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/constants/Colors";
import {
  formatCategory,
  formatIncidentStatus,
  getIncident,
  type IncidentDetail,
} from "@/lib/api";

export default function IncidentDetailScreen() {
  const { incidentId } = useLocalSearchParams<{ incidentId: string }>();
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void getIncident(incidentId)
      .then((result) => {
        if (active) setIncident(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "This report couldn't be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [incidentId]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/explore" style={styles.backLink}>
          <Ionicons name="arrow-back" size={18} color={colors.brand} />
          <Text style={styles.backText}>Back to explore</Text>
        </Link>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading report…</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="alert-circle-outline"
              size={26}
              color={colors.danger}
            />
            <Text style={styles.stateTitle}>Report unavailable</Text>
            <Text style={styles.stateText}>{error}</Text>
          </View>
        ) : incident ? (
          <>
            <View style={styles.titleCard}>
              <View style={styles.topRow}>
                <View style={styles.category}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={16}
                    color={colors.brand}
                  />
                  <Text style={styles.categoryText}>
                    {formatCategory(incident.category)}
                  </Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>
                    {formatIncidentStatus(incident.moderation_status)}
                  </Text>
                </View>
              </View>
              <Text style={styles.title}>{incident.title}</Text>
              <View style={styles.location}>
                <Ionicons
                  name="location-outline"
                  size={17}
                  color={colors.muted}
                />
                <Text style={styles.locationText}>
                  {incident.locality}, Ward {incident.ward},{" "}
                  {incident.municipality}, {incident.district}
                </Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>About this report</Text>
              <Text style={styles.bodyText}>{incident.description}</Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Report details</Text>
              <DetailRow
                icon="time-outline"
                label="Last updated"
                value={new Date(incident.updated_at).toLocaleDateString(
                  "en-NP",
                  { dateStyle: "medium" },
                )}
              />
              <DetailRow
                icon="people-outline"
                label="Community confirmations"
                value={String(incident.confirmation_count)}
              />
              {incident.latitude && incident.longitude ? (
                <DetailRow
                  icon="navigate-outline"
                  label="Coordinates"
                  value={`${incident.latitude}, ${incident.longitude}`}
                />
              ) : null}
            </View>

            {incident.updates.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Status history</Text>
                <View style={styles.timeline}>
                  {incident.updates.map((update, index) => (
                    <View style={styles.timelineRow} key={update.id}>
                      <View style={styles.timelineMarker}>
                        <View style={styles.timelineDot} />
                        {index < incident.updates.length - 1 ? (
                          <View style={styles.timelineLine} />
                        ) : null}
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={styles.timelineTitle}>
                          {formatCategory(update.new_status.replaceAll("_", " "))}
                        </Text>
                        <Text style={styles.timelineReason}>
                          {update.reason}
                        </Text>
                        <Text style={styles.timelineDate}>
                          {new Date(update.created_at).toLocaleDateString(
                            "en-NP",
                            { dateStyle: "medium" },
                          )}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {incident.media.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Attachments</Text>
                <Text style={styles.bodyText}>
                  {incident.media.length} {incident.media.length === 1 ? "file" : "files"} attached
                </Text>
              </View>
            ) : null}

            <Text style={styles.disclaimer}>
              Community information only — not an emergency-response service.
            </Text>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={17} color={colors.muted} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 14,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  backText: {
    color: colors.brand,
    fontSize: 13,
    fontWeight: "700",
  },
  titleCard: {
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: colors.surface,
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
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.brandSoft,
  },
  statusText: {
    color: colors.brandDark,
    fontSize: 10,
    fontWeight: "800",
  },
  title: {
    color: colors.ink,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  location: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
  },
  locationText: {
    flex: 1,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  section: {
    padding: 17,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  bodyText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 21,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 3,
  },
  detailLabel: {
    flex: 1,
    color: colors.muted,
    fontSize: 12,
  },
  detailValue: {
    maxWidth: "48%",
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
  },
  timeline: {
    gap: 2,
  },
  timelineRow: {
    minHeight: 75,
    flexDirection: "row",
    gap: 12,
  },
  timelineMarker: {
    alignItems: "center",
    width: 14,
  },
  timelineDot: {
    width: 10,
    height: 10,
    marginTop: 4,
    borderRadius: 5,
    backgroundColor: colors.brand,
  },
  timelineLine: {
    width: 1,
    flex: 1,
    marginTop: 4,
    backgroundColor: colors.border,
  },
  timelineContent: {
    flex: 1,
    gap: 4,
    paddingBottom: 10,
  },
  timelineTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  timelineReason: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  timelineDate: {
    color: colors.muted,
    fontSize: 10,
  },
  stateCard: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  stateTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  stateText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  disclaimer: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
});
