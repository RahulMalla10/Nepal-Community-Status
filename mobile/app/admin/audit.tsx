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
import { colors } from "@/constants/Colors";
import {
  getAdminAuditLogs,
  type AdminAuditLog,
  type AdminAuditLogPage,
} from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

const PAGE_SIZE = 50;

export default function AdminAuditScreen() {
  const { accessToken } = useAuth();
  const [page, setPage] = useState<AdminAuditLogPage | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    setLoading(true);
    setError("");
    void getAdminAuditLogs(accessToken, pageNumber)
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Couldn't load the audit log.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [accessToken, pageNumber]);

  function refresh() {
    if (!accessToken) return;
    setRefreshing(true);
    setError("");
    void getAdminAuditLogs(accessToken, pageNumber)
      .then(setPage)
      .catch((loadError: unknown) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Couldn't refresh the audit log.",
        );
      })
      .finally(() => setRefreshing(false));
  }

  const totalPages = page
    ? Math.max(1, Math.ceil(page.total / PAGE_SIZE))
    : 1;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.header}>
          <Link href="/admin" asChild>
            <Pressable accessibilityRole="button" style={styles.backLink}>
              <Ionicons name="chevron-back" size={17} color={colors.brand} />
              <Text style={styles.backText}>Dashboard</Text>
            </Pressable>
          </Link>
          <Text style={styles.eyebrow}>ADMINISTRATION</Text>
          <Text style={styles.heading}>Audit log</Text>
          <Text style={styles.description}>
            A chronological record of report status changes.
          </Text>
        </View>

        {page ? (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryText}>{page.total} recorded actions</Text>
            <Text style={styles.pageText}>
              Page {pageNumber} of {totalPages}
            </Text>
          </View>
        ) : null}
        {loading && !page ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading audit entries...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={24}
              color={colors.danger}
            />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : page?.items.length ? (
          <View style={styles.auditList}>
            {page.items.map((entry) => (
              <AuditEntry key={entry.id} entry={entry} />
            ))}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <Ionicons name="time-outline" size={25} color={colors.muted} />
            <Text style={styles.stateText}>No audit entries yet.</Text>
          </View>
        )}

        {page && totalPages > 1 ? (
          <View style={styles.pagination}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: pageNumber <= 1 }}
              disabled={pageNumber <= 1}
              onPress={() => setPageNumber((current) => current - 1)}
              style={styles.pageButton}
            >
              <Text style={styles.pageButtonText}>Previous</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: pageNumber >= totalPages }}
              disabled={pageNumber >= totalPages}
              onPress={() => setPageNumber((current) => current + 1)}
              style={styles.pageButton}
            >
              <Text style={styles.pageButtonText}>Next</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function AuditEntry({ entry }: { entry: AdminAuditLog }) {
  return (
    <View style={styles.entry}>
      <View style={styles.entryHeader}>
        <View style={styles.actionIcon}>
          <Ionicons
            name={
              entry.new_status === "resolved"
                ? "checkmark-done-outline"
                : "checkmark-circle-outline"
            }
            size={17}
            color={colors.brand}
          />
        </View>
        <View style={styles.entryTitleBlock}>
          <Text style={styles.entryTitle}>
            {entry.previous_status} to {entry.new_status}
          </Text>
          <Text style={styles.timestamp}>
            {new Date(entry.created_at).toLocaleString()}
          </Text>
        </View>
      </View>
      <View style={styles.entryDetails}>
        <Text style={styles.detailLabel}>Report</Text>
        <Text selectable style={styles.detailValue}>
          {entry.incident_id}
        </Text>
      </View>
      <View style={styles.entryDetails}>
        <Text style={styles.detailLabel}>Administrator</Text>
        <Text selectable style={styles.detailValue}>
          {entry.admin_user_id ?? "Account removed"}
        </Text>
      </View>
      {entry.note ? (
        <Text style={styles.note}>"{entry.note}"</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    padding: 20,
    paddingBottom: 36,
  },
  header: {
    gap: 6,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginBottom: 7,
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
    fontSize: 27,
    fontWeight: "800",
  },
  description: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "800",
  },
  pageText: {
    color: colors.muted,
    fontSize: 10,
  },
  auditList: {
    gap: 10,
  },
  entry: {
    gap: 11,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },
  entryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  actionIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
  },
  entryTitleBlock: {
    flex: 1,
    gap: 3,
  },
  entryTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  timestamp: {
    color: colors.muted,
    fontSize: 9,
  },
  entryDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  detailLabel: {
    color: colors.muted,
    fontSize: 10,
  },
  detailValue: {
    flex: 1,
    color: colors.ink,
    fontSize: 9,
    fontWeight: "700",
    textAlign: "right",
  },
  note: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 10,
    lineHeight: 15,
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
  stateText: {
    color: colors.muted,
    fontSize: 12,
  },
  errorText: {
    color: colors.danger,
    fontSize: 11,
    lineHeight: 16,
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
  pagination: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  pageButton: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.surface,
  },
  pageButtonText: {
    color: colors.brand,
    fontSize: 11,
    fontWeight: "800",
  },
});
