import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import IncidentCard from "@/components/IncidentCard";
import SosAction from "@/components/SosAction";
import { colors } from "@/constants/Colors";
import { getIncidentSummary, type IncidentSummary } from "@/lib/api";

export default function HomeScreen() {
  const [summary, setSummary] = useState<IncidentSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [retry, setRetry] = useState(0);

  const loadSummary = useCallback(async () => {
    setError("");
    try {
      setSummary(await getIncidentSummary());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Reports couldn't be loaded.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, retry]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadSummary();
  }, [loadSummary]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brandLockup}>
            <View style={styles.brandMark}>
              <Ionicons name="location" size={19} color={colors.surface} />
            </View>
            <View>
              <Text style={styles.brandName}>NEPAL COMMUNITY STATUS</Text>
              <Text style={styles.brandCaption}>Local updates, together</Text>
            </View>
          </View>
          <View style={styles.nepalPill}>
            <View style={styles.liveDot} />
            <Text style={styles.nepalPillText}>NEPAL</Text>
          </View>
        </View>

        <View style={styles.intro}>
          <Text style={styles.eyebrow}>COMMUNITY INFORMATION</Text>
          <Text style={styles.heading}>Know what’s happening nearby.</Text>
          <Text style={styles.introBody}>
            See local infrastructure reports and follow them as the community
            shares updates.
          </Text>
        </View>

        <Link href="/explore" asChild>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.exploreButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <View style={styles.exploreIcon}>
              <Ionicons name="map-outline" size={20} color={colors.brandDark} />
            </View>
            <View style={styles.exploreCopy}>
              <Text style={styles.exploreTitle}>Explore community reports</Text>
              <Text style={styles.exploreSubtitle}>
                Browse verified and community updates
              </Text>
            </View>
            <Ionicons
              name="arrow-forward"
              size={19}
              color={colors.brandDark}
            />
          </Pressable>
        </Link>

        <SosAction />

        <View style={styles.statsRow}>
          <StatCard
            label="Verified reports"
            value={summary?.active_count}
            icon="checkmark-circle-outline"
            tint={colors.brandSoft}
          />
          <StatCard
            label="Resolved"
            value={summary?.resolved_count}
            icon="sparkles-outline"
            tint="#FFF3E3"
          />
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Recent updates</Text>
            <Text style={styles.sectionSubtitle}>
              Latest reports from the community
            </Text>
          </View>
          <Link href="/explore" style={styles.seeAll}>
            See all
          </Link>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading community updates…</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={25}
              color={colors.muted}
            />
            <Text style={styles.stateTitle}>Updates aren’t available</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : summary?.recent_incidents.length ? (
          <View style={styles.incidentList}>
            {summary.recent_incidents.slice(0, 3).map((incident) => (
              <IncidentCard incident={incident} key={incident.id} />
            ))}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <Ionicons
              name="chatbubbles-outline"
              size={25}
              color={colors.muted}
            />
            <Text style={styles.stateTitle}>No reports yet</Text>
            <Text style={styles.stateText}>
              Community updates will appear here when they’re shared.
            </Text>
          </View>
        )}

        <View style={styles.disclaimer}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={colors.muted}
          />
          <Text style={styles.disclaimerText}>
            Community information only — not an emergency-response service.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({
  label,
  value,
  icon,
  tint,
}: {
  label: string;
  value: number | undefined;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={19} color={colors.brandDark} />
      </View>
      <Text style={styles.statValue}>
        {value === undefined ? "—" : value.toLocaleString()}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 20,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMark: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.brand,
  },
  brandName: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  brandCaption: {
    marginTop: 2,
    color: colors.muted,
    fontSize: 11,
  },
  nepalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 30,
    backgroundColor: colors.surface,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.brand,
  },
  nepalPillText: {
    color: colors.ink,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  intro: {
    gap: 9,
    paddingTop: 8,
  },
  eyebrow: {
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  heading: {
    maxWidth: 330,
    color: colors.ink,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  introBody: {
    maxWidth: 340,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  exploreButton: {
    minHeight: 78,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
  },
  buttonPressed: {
    opacity: 0.75,
  },
  exploreIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  exploreCopy: {
    flex: 1,
    gap: 4,
  },
  exploreTitle: {
    color: colors.brandDark,
    fontSize: 14,
    fontWeight: "800",
  },
  exploreSubtitle: {
    color: colors.muted,
    fontSize: 11,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
  },
  statCard: {
    flex: 1,
    minHeight: 115,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  statIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  statValue: {
    marginTop: 10,
    color: colors.ink,
    fontSize: 23,
    lineHeight: 27,
    fontWeight: "800",
  },
  statLabel: {
    marginTop: 2,
    color: colors.muted,
    fontSize: 11,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: "800",
  },
  sectionSubtitle: {
    marginTop: 4,
    color: colors.muted,
    fontSize: 12,
  },
  seeAll: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "800",
  },
  incidentList: {
    gap: 10,
  },
  stateCard: {
    minHeight: 142,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  stateTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },
  stateText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 2,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
  },
  retryText: {
    color: colors.brandDark,
    fontSize: 12,
    fontWeight: "800",
  },
  disclaimer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingTop: 2,
  },
  disclaimerText: {
    flex: 1,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
});
