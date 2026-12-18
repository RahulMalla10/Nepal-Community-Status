import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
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
import AdminIncidentCard from "@/components/AdminIncidentCard";
import { colors } from "@/constants/Colors";
import {
  getAdminDashboardStats,
  getAdminIncidents,
  type AdminDashboardStats,
  type AdminIncident,
} from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

export default function AdminDashboardScreen() {
  const { accessToken } = useAuth();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [pending, setPending] = useState<AdminIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadDashboard(isRefresh = false) {
    if (!accessToken) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [nextStats, nextReports] = await Promise.all([
        getAdminDashboardStats(accessToken),
        getAdminIncidents(accessToken, { status: "pending", page_size: 5 }),
      ]);
      setStats(nextStats);
      setPending(nextReports.items);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Couldn't load the administrator dashboard.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [accessToken]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.header}>
          <Link href="/account" asChild>
            <Pressable accessibilityRole="button" style={styles.backLink}>
              <Ionicons name="chevron-back" size={17} color={colors.brand} />
              <Text style={styles.backText}>Account</Text>
            </Pressable>
          </Link>
          <Text style={styles.eyebrow}>COMMUNITY STATUS ADMIN</Text>
          <Text style={styles.heading}>Dashboard</Text>
          <Text style={styles.description}>
            Review incoming community reports and track moderation activity.
          </Text>
        </View>

        <View style={styles.quickLinks}>
          <Link href="/admin/reports" asChild>
            <Pressable accessibilityRole="button" style={styles.quickLink}>
              <Ionicons name="document-text-outline" size={18} color={colors.brand} />
              <Text style={styles.quickLinkText}>Manage reports</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          </Link>
          <Link href="/admin/audit" asChild>
            <Pressable accessibilityRole="button" style={styles.quickLink}>
              <Ionicons name="time-outline" size={18} color={colors.brand} />
              <Text style={styles.quickLinkText}>Audit log</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          </Link>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading dashboard...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={24}
              color={colors.danger}
            />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadDashboard()}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : stats ? (
          <>
            <View style={styles.statsGrid}>
              <StatCard
                label="Pending review"
                value={stats.pending_incidents}
                icon="hourglass-outline"
                accent
              />
              <StatCard
                label="Verified"
                value={stats.verified_incidents}
                icon="checkmark-circle-outline"
              />
              <StatCard
                label="Resolved"
                value={stats.resolved_incidents}
                icon="checkmark-done-outline"
              />
              <StatCard
                label="Submitted today"
                value={stats.reports_submitted_today}
                icon="today-outline"
              />
            </View>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Needs review</Text>
              <Link href="/admin/reports" asChild>
                <Pressable accessibilityRole="button">
                  <Text style={styles.seeAll}>See all</Text>
                </Pressable>
              </Link>
            </View>
            {pending.length ? (
              <View style={styles.reportList}>
                {pending.map((incident) => (
                  <AdminIncidentCard key={incident.id} incident={incident} />
                ))}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={24}
                  color={colors.brand}
                />
                <Text style={styles.stateText}>No reports awaiting review.</Text>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: number;
  icon: keyof typeof Ionicons.glyphMap;
  accent?: boolean;
}) {
  return (
    <View style={[styles.statCard, accent && styles.statCardAccent]}>
      <Ionicons
        name={icon}
        size={18}
        color={accent ? colors.brandDark : colors.brand}
      />
      <Text style={styles.statValue}>{value}</Text>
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
    gap: 18,
    padding: 20,
    paddingBottom: 36,
  },
  header: {
    gap: 7,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  backText: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "700",
  },
  eyebrow: {
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  heading: {
    color: colors.ink,
    fontSize: 29,
    fontWeight: "800",
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  quickLinks: {
    gap: 9,
  },
  quickLink: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
  },
  quickLinkText: {
    flex: 1,
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    width: "48%",
    minHeight: 110,
    justifyContent: "space-between",
    gap: 6,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },
  statCardAccent: {
    borderColor: "#C7E4D9",
    backgroundColor: colors.brandSoft,
  },
  statValue: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "800",
  },
  statLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  seeAll: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "800",
  },
  reportList: {
    gap: 10,
  },
  stateCard: {
    alignItems: "center",
    gap: 10,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },
  stateText: {
    color: colors.muted,
    fontSize: 12,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
  },
  retryButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
  },
  retryText: {
    color: colors.brandDark,
    fontSize: 12,
    fontWeight: "800",
  },
});
