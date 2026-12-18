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
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AdminIncidentCard from "@/components/AdminIncidentCard";
import { colors } from "@/constants/Colors";
import {
  getAdminIncidents,
  type AdminIncidentPage,
} from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

type ReportStatus = "all" | "pending" | "verified" | "resolved";
type ReportFilters = {
  status: ReportStatus;
  search: string;
  dateFrom: string;
  dateTo: string;
  page: number;
};

const statuses: { value: ReportStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "resolved", label: "Resolved" },
];

export default function AdminReportsScreen() {
  const { accessToken } = useAuth();
  const [filters, setFilters] = useState<ReportFilters>({
    status: "pending",
    search: "",
    dateFrom: "",
    dateTo: "",
    page: 1,
  });
  const [searchDraft, setSearchDraft] = useState("");
  const [dateFromDraft, setDateFromDraft] = useState("");
  const [dateToDraft, setDateToDraft] = useState("");
  const [results, setResults] = useState<AdminIncidentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    setLoading(true);
    setError("");
    setResults(null);
    void getAdminIncidents(accessToken, {
      status: filters.status,
      search: filters.search || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      page: filters.page,
      page_size: 20,
    })
      .then((page) => {
        if (active) setResults(page);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Couldn't load reports.",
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
  }, [accessToken, filters]);

  function applyFilters() {
    const from = dateFromDraft.trim();
    const to = dateToDraft.trim();
    if ((from && !isValidDate(from)) || (to && !isValidDate(to))) {
      setFilterError("Enter dates in YYYY-MM-DD format.");
      return;
    }
    if (from && to && from > to) {
      setFilterError("Start date must be on or before end date.");
      return;
    }
    setFilterError("");
    setFilters((current) => ({
      ...current,
      search: searchDraft.trim(),
      dateFrom: from,
      dateTo: to,
      page: 1,
    }));
  }

  function changeStatus(status: ReportStatus) {
    setFilterError("");
    setFilters((current) => ({ ...current, status, page: 1 }));
  }

  function changePage(page: number) {
    setFilters((current) => ({ ...current, page }));
  }

  function refresh() {
    if (!accessToken) return;
    setRefreshing(true);
    setError("");
    void getAdminIncidents(accessToken, {
      status: filters.status,
      search: filters.search || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      page: filters.page,
      page_size: 20,
    })
      .then(setResults)
      .catch((loadError: unknown) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Couldn't refresh reports.",
        );
      })
      .finally(() => setRefreshing(false));
  }

  const items = results?.items ?? [];
  const pageCount = results?.total_pages ?? 1;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
          <Text style={styles.eyebrow}>MODERATION</Text>
          <Text style={styles.heading}>Community reports</Text>
        </View>

        <View style={styles.filters}>
          <Text style={styles.fieldLabel}>Filter by status</Text>
          <View style={styles.statusRow}>
            {statuses.map((status) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: filters.status === status.value }}
                key={status.value}
                onPress={() => changeStatus(status.value)}
                style={[
                  styles.statusChip,
                  filters.status === status.value && styles.statusChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    filters.status === status.value &&
                      styles.statusChipTextSelected,
                  ]}
                >
                  {status.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Search reports</Text>
          <TextInput
            accessibilityLabel="Search reports"
            autoCapitalize="none"
            onChangeText={setSearchDraft}
            onSubmitEditing={applyFilters}
            placeholder="Title, locality, or reporter"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={styles.input}
            value={searchDraft}
          />
          <View style={styles.dateFields}>
            <View style={styles.dateField}>
              <Text style={styles.smallLabel}>From date</Text>
              <TextInput
                accessibilityLabel="From date"
                onChangeText={setDateFromDraft}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.muted}
                style={styles.input}
                value={dateFromDraft}
              />
            </View>
            <View style={styles.dateField}>
              <Text style={styles.smallLabel}>To date</Text>
              <TextInput
                accessibilityLabel="To date"
                onChangeText={setDateToDraft}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.muted}
                style={styles.input}
                value={dateToDraft}
              />
            </View>
          </View>
          {filterError ? (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {filterError}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={applyFilters}
            style={styles.applyButton}
          >
            <Ionicons name="search" size={16} color={colors.surface} />
            <Text style={styles.applyText}>Apply filters</Text>
          </Pressable>
        </View>

        <View style={styles.resultsHeading}>
          <Text style={styles.sectionTitle}>
            {results ? `${results.total} reports` : "Reports"}
          </Text>
          {results ? (
            <Text style={styles.pageText}>
              Page {results.page} of {Math.max(pageCount, 1)}
            </Text>
          ) : null}
        </View>
        {loading && !results ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading reports...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.applyButton}>
              <Text style={styles.applyText}>Try again</Text>
            </Pressable>
          </View>
        ) : items.length ? (
          <View style={styles.reportList}>
            {items.map((incident) => (
              <AdminIncidentCard key={incident.id} incident={incident} />
            ))}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <Ionicons
              name="file-tray-outline"
              size={25}
              color={colors.muted}
            />
            <Text style={styles.stateText}>No reports match these filters.</Text>
          </View>
        )}
        {results && pageCount > 1 ? (
          <View style={styles.pagination}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: filters.page <= 1 }}
              disabled={filters.page <= 1}
              onPress={() => changePage(filters.page - 1)}
              style={styles.pageButton}
            >
              <Text style={styles.pageButtonText}>Previous</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: filters.page >= pageCount }}
              disabled={filters.page >= pageCount}
              onPress={() => changePage(filters.page + 1)}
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

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 15,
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
    fontSize: 25,
    lineHeight: 31,
    fontWeight: "800",
  },
  filters: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "800",
  },
  statusRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  statusChip: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: colors.background,
  },
  statusChipSelected: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  statusChipText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  statusChipTextSelected: {
    color: colors.brandDark,
  },
  input: {
    minHeight: 43,
    flex: 1,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 11,
  },
  dateFields: {
    flexDirection: "row",
    gap: 9,
  },
  dateField: {
    flex: 1,
    gap: 5,
  },
  smallLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  applyButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 11,
    backgroundColor: colors.brand,
  },
  applyText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: "800",
  },
  resultsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  pageText: {
    color: colors.muted,
    fontSize: 10,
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
  stateText: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
  },
  errorText: {
    color: colors.danger,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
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
