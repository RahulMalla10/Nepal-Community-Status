import { Ionicons } from "@expo/vector-icons";
import { Camera, Map, Marker } from "@maplibre/maplibre-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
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
import IncidentCard from "@/components/IncidentCard";
import { colors } from "@/constants/Colors";
import { getIncidents, type Incident } from "@/lib/api";

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const categoryIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  electricity: "flash-outline",
  water: "water-outline",
  road: "car-outline",
  landslide: "warning-outline",
  internet: "wifi-outline",
  construction: "construct-outline",
  other: "help-circle-outline",
};

type Filters = {
  district?: string;
  ward?: number;
};

function parseLocationSearch(value: string) {
  const query = value.trim().replace(/\s+/g, " ");
  const wardMatch = query.match(
    /\bward\s*(?:no\.?|number)?\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+ward\b/i,
  );
  const ward = wardMatch ? Number(wardMatch[1] ?? wardMatch[2]) : undefined;

  if (ward !== undefined && (ward < 1 || ward > 33)) {
    return { filters: null, error: "Ward must be between 1 and 33." };
  }

  const district = query
    .replace(wardMatch?.[0] ?? "", "")
    .replace(/[,/]/g, " ")
    .trim();

  if (!district && ward === undefined) {
    return { filters: {}, error: "" };
  }

  return {
    filters: {
      ...(district ? { district } : {}),
      ...(ward !== undefined ? { ward } : {}),
    },
    error: "",
  };
}

export default function ExploreScreen() {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<"map" | "list">("map");
  const [mapError, setMapError] = useState(false);
  const [mapRetry, setMapRetry] = useState(0);

  const mappedIncidents = useMemo(
    () =>
      incidents.filter(
        (incident) =>
          incident.latitude !== null &&
          incident.longitude !== null &&
          Number.isFinite(Number(incident.latitude)) &&
          Number.isFinite(Number(incident.longitude)),
      ),
    [incidents],
  );

  const loadIncidents = useCallback(async () => {
    setError("");
    try {
      const page = await getIncidents(filters);
      setIncidents(page.items);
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
  }, [filters]);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents, retry]);

  const submitSearch = () => {
    const result = parseLocationSearch(query);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError("");
    setFilters(result.filters ?? {});
    setRetry((value) => value + 1);
  };

  const clearSearch = () => {
    setQuery("");
    setError("");
    setFilters({});
    setRetry((value) => value + 1);
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadIncidents();
  }, [loadIncidents]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.screen}>
        <View style={styles.content}>
          <Text style={styles.eyebrow}>COMMUNITY REPORTS</Text>
          <Text style={styles.heading}>Explore your community</Text>
          <Text style={styles.description}>
            Browse local infrastructure updates shared by people nearby.
          </Text>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color={colors.muted} />
            <TextInput
              accessibilityLabel="Search by district or ward"
              autoCapitalize="words"
              onChangeText={setQuery}
              onSubmitEditing={submitSearch}
              placeholder="District or ward, e.g. Kathmandu Ward 3"
              placeholderTextColor={colors.muted}
              returnKeyType="search"
              style={styles.searchInput}
              value={query}
            />
            {query.length > 0 && (
              <Pressable
                accessibilityLabel="Clear search"
                accessibilityRole="button"
                onPress={clearSearch}
                hitSlop={8}
              >
                <Ionicons
                  name="close-circle"
                  size={19}
                  color={colors.muted}
                />
              </Pressable>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={submitSearch}
            style={({ pressed }) => [
              styles.searchButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.searchButtonText}>Search reports</Text>
          </Pressable>

          <View style={styles.viewPicker}>
            {(["map", "list"] as const).map((nextView) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: view === nextView }}
                key={nextView}
                onPress={() => setView(nextView)}
                style={[
                  styles.viewOption,
                  view === nextView && styles.viewOptionSelected,
                ]}
              >
                <Ionicons
                  name={
                    nextView === "map" ? "map-outline" : "list-outline"
                  }
                  size={16}
                  color={view === nextView ? colors.brandDark : colors.muted}
                />
                <Text
                  style={[
                    styles.viewOptionText,
                    view === nextView && styles.viewOptionTextSelected,
                  ]}
                >
                  {nextView === "map" ? "Map" : "List"}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.resultHeading}>
            <View>
              <Text style={styles.sectionTitle}>
                {filters.district || filters.ward
                  ? "Matching reports"
                  : "All reports"}
              </Text>
              <Text style={styles.sectionCaption}>
                {view === "map"
                  ? `${mappedIncidents.length} of ${incidents.length} with a map location`
                  : incidents.length === 1
                    ? "1 report"
                    : `${incidents.length} reports shown`}
              </Text>
            </View>
            <View style={styles.resultActions}>
              <Pressable
                accessibilityLabel="Refresh reports"
                accessibilityRole="button"
                disabled={refreshing}
                onPress={onRefresh}
                style={styles.iconButton}
              >
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={colors.brand}
                />
              </Pressable>
              {filters.district || filters.ward ? (
                <Pressable onPress={clearSearch} accessibilityRole="button">
                  <Text style={styles.clearText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading reports…</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={25}
              color={colors.muted}
            />
            <Text style={styles.stateTitle}>Couldn’t load reports</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : view === "map" ? (
          <IncidentMap
            incidents={mappedIncidents}
            error={mapError}
            onError={() => setMapError(true)}
            onRetry={() => {
              setMapError(false);
              setMapRetry((value) => value + 1);
            }}
            onReady={() => setMapError(false)}
            retryKey={mapRetry}
          />
        ) : incidents.length ? (
          <ScrollView
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.list}>
              {incidents.map((incident) => (
                <IncidentCard incident={incident} key={incident.id} />
              ))}
            </View>
            <Text style={styles.disclaimer}>
              Reports are community information, not emergency-response
              services.
            </Text>
          </ScrollView>
        ) : (
          <View style={styles.stateCard}>
            <Ionicons
              name="search-outline"
              size={25}
              color={colors.muted}
            />
            <Text style={styles.stateTitle}>No matching reports</Text>
            <Text style={styles.stateText}>
              Try a different district or ward, or clear your search.
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function IncidentMap({
  incidents,
  error,
  onError,
  onRetry,
  onReady,
  retryKey,
}: {
  incidents: Incident[];
  error: boolean;
  onError: () => void;
  onRetry: () => void;
  onReady: () => void;
  retryKey: number;
}) {
  return (
    <View style={styles.mapContainer}>
      <Map
        key={retryKey}
        attribution
        compass
        mapStyle={MAP_STYLE_URL}
        onDidFailLoadingMap={onError}
        onDidFinishLoadingMap={onReady}
        scaleBar
        style={StyleSheet.absoluteFill}
      >
        <Camera
          initialViewState={{
            center: [85.324, 27.7172],
            zoom: 6,
          }}
        />
        {incidents.map((incident) => (
          <Marker
            id={incident.id}
            key={incident.id}
            lngLat={[Number(incident.longitude), Number(incident.latitude)]}
            onPress={() =>
              router.push({
                pathname: "/incidents/[incidentId]",
                params: { incidentId: incident.id },
              })
            }
          >
            <View
              accessibilityLabel={`${incident.category} report: ${incident.title}`}
              accessibilityRole="button"
              style={[
                styles.marker,
                {
                  backgroundColor:
                    incident.moderation_status === "verified"
                      ? colors.brand
                      : incident.moderation_status === "resolved"
                        ? colors.accent
                        : colors.danger,
                },
              ]}
            >
              <Ionicons
                name={categoryIcons[incident.category] ?? "help-circle-outline"}
                size={14}
                color={colors.surface}
              />
            </View>
          </Marker>
        ))}
      </Map>

      {incidents.length === 0 && !error ? (
        <View style={styles.mapNotice}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={colors.brand}
          />
          <Text style={styles.mapNoticeText}>
            No reports with map locations. Switch to List to browse all
            reports.
          </Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.mapErrorCard}>
          <Ionicons
            name="map-outline"
            size={22}
            color={colors.muted}
          />
          <Text style={styles.stateTitle}>Map tiles unavailable</Text>
          <Text style={styles.stateText}>
            Check your connection or switch to List to browse reports.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>Retry map</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 10,
  },
  eyebrow: {
    marginTop: 6,
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  heading: {
    color: colors.ink,
    fontSize: 29,
    lineHeight: 35,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  description: {
    marginBottom: 6,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  searchBox: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    color: colors.ink,
    fontSize: 13,
  },
  searchButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.brand,
  },
  pressed: {
    opacity: 0.78,
  },
  searchButtonText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: "800",
  },
  viewPicker: {
    minHeight: 42,
    padding: 3,
    flexDirection: "row",
    borderRadius: 13,
    backgroundColor: colors.neutralSoft,
  },
  viewOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 10,
  },
  viewOptionSelected: {
    backgroundColor: colors.surface,
  },
  viewOptionText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  viewOptionTextSelected: {
    color: colors.brandDark,
  },
  resultHeading: {
    marginTop: 2,
    marginBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "800",
  },
  sectionCaption: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 11,
  },
  clearText: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "700",
  },
  resultActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  list: {
    gap: 10,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 16,
  },
  mapContainer: {
    flex: 1,
    minHeight: 260,
    overflow: "hidden",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  marker: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 4,
  },
  mapNotice: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  mapNoticeText: {
    flex: 1,
    color: colors.ink,
    fontSize: 11,
    lineHeight: 16,
  },
  mapErrorCard: {
    position: "absolute",
    top: "30%",
    left: 24,
    right: 24,
    alignItems: "center",
    gap: 8,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  stateCard: {
    minHeight: 165,
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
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
    marginTop: 8,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
});
