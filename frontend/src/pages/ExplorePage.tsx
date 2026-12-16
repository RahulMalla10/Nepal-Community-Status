import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, LocateFixed, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as maplibregl from "maplibre-gl";
import PhotoLightbox from "../components/PhotoLightbox";
import { resolveMediaUrl } from "../lib/mediaUrl";
import {
  districts,
  englishDistrictName,
  englishMunicipalityName,
  municipalitiesForDistrict,
} from "../data/nepalAdministrativeAreas";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

type Incident = {
  id: string;
  title: string;
  category: string;
  district: string;
  municipality: string;
  ward: number;
  locality: string;
  latitude: string | null;
  longitude: string | null;
  lifecycle_status: string;
  verification_status: string;
  moderation_status: "pending" | "verified" | "resolved";
  updated_at: string;
  media_preview: {
    kind: string;
    url: string;
    content_type: string;
    original_name: string;
  } | null;
};

type IncidentPage = {
  items: Incident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

type Filters = {
  district: string;
  municipality: string;
  ward: string;
  locality: string;
  category: string;
  lifecycleStatus: string;
};

const emptyFilters: Filters = {
  district: "",
  municipality: "",
  ward: "",
  locality: "",
  category: "",
  lifecycleStatus: "",
};

const categoryMarkers: Record<
  string,
  { label: string; symbol: string; color: string }
> = {
  electricity: { label: "Electricity", symbol: "⚡", color: "#b45309" },
  water: { label: "Water", symbol: "💧", color: "#0369a1" },
  road: { label: "Road", symbol: "↗", color: "#475569" },
  landslide: { label: "Landslide", symbol: "▲", color: "#b91c1c" },
  internet: { label: "Internet", symbol: "⌁", color: "#6d28d9" },
  construction: { label: "Construction", symbol: "⚒", color: "#c2410c" },
  other: { label: "Other", symbol: "•", color: "#0f766e" },
};

type SearchAreaGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

type SearchAreaFeature = {
  type: "Feature";
  properties: { name: string };
  geometry: SearchAreaGeometry;
};

type MapArea = {
  feature: SearchAreaFeature;
  bounds: [[number, number], [number, number]];
};

type NominatimResult = {
  boundingbox: [string, string, string, string];
  geojson?: unknown;
};

function parseLocationSearch(value: string) {
  const query = value.trim().replace(/\s+/g, " ");
  if (!query) return { filters: emptyFilters, error: "" };

  const normalizedQuery = query
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const district = [...districts]
    .sort((left, right) => right.length - left.length)
    .find((name) => {
      const normalizedDistrict = name
        .toLocaleLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
      return ` ${normalizedQuery} `.includes(` ${normalizedDistrict} `);
    });
  if (!district) {
    return {
      filters: emptyFilters,
      error: "Enter a district, or a ward and district.",
    };
  }

  const wardMatch = query.match(
    /\bward\s*(?:no\.?|number)?\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+ward\b/i,
  );
  const wardNumber = Number(wardMatch?.[1] ?? wardMatch?.[2]);
  if (wardMatch && (wardNumber < 1 || wardNumber > 33)) {
    return {
      filters: emptyFilters,
      error: "Ward must be between 1 and 33.",
    };
  }
  const municipality = municipalitiesForDistrict(district).find((name) =>
    query.toLocaleLowerCase().includes(name.toLocaleLowerCase()),
  );

  return {
    filters: {
      ...emptyFilters,
      district,
      municipality: municipality ?? "",
      ward: wardMatch ? String(wardNumber) : "",
    },
    error: "",
  };
}

function isSearchAreaGeometry(value: unknown): value is SearchAreaGeometry {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false;
  }
  return (
    (value.type === "Polygon" || value.type === "MultiPolygon") &&
    "coordinates" in value &&
    Array.isArray(value.coordinates)
  );
}

function getMapArea(result: NominatimResult, name: string): MapArea | null {
  const [south, north, west, east] = result.boundingbox.map(Number);
  if (![south, north, west, east].every(Number.isFinite)) return null;

  const geometry = isSearchAreaGeometry(result.geojson)
    ? result.geojson
    : {
        type: "Polygon" as const,
        coordinates: [
          [
            [west, south],
            [east, south],
            [east, north],
            [west, north],
            [west, south],
          ],
        ],
      };

  return {
    feature: {
      type: "Feature",
      properties: { name },
      geometry,
    },
    bounds: [
      [west, south],
      [east, north],
    ],
  };
}

function displayMapArea(map: maplibregl.Map, area: MapArea) {
  if (!map.isStyleLoaded()) {
    map.once("load", () => displayMapArea(map, area));
    return;
  }

  const sourceId = "search-area";
  const existingSource = map.getSource(sourceId);
  if (existingSource instanceof maplibregl.GeoJSONSource) {
    existingSource.setData(area.feature);
  } else {
    map.addSource(sourceId, { type: "geojson", data: area.feature });
    map.addLayer({
      id: "search-area-fill",
      type: "fill",
      source: sourceId,
      paint: { "fill-color": "#0f766e", "fill-opacity": 0.13 },
    });
    map.addLayer({
      id: "search-area-outline",
      type: "line",
      source: sourceId,
      paint: { "line-color": "#0f766e", "line-width": 2 },
    });
  }
  map.fitBounds(area.bounds, { padding: 48, maxZoom: 12, duration: 500 });
}

function focusOnIncidentMarkers(map: maplibregl.Map, incidents: Incident[]) {
  const locations = incidents.flatMap((incident) => {
    const latitude = Number(incident.latitude);
    const longitude = Number(incident.longitude);
    return incident.latitude !== null &&
      incident.longitude !== null &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
      ? [[longitude, latitude] as [number, number]]
      : [];
  });
  if (locations.length === 0) return;

  if (locations.length === 1) {
    map.easeTo({ center: locations[0], zoom: 12, duration: 500 });
    return;
  }

  const bounds = locations.reduce(
    (current, location) => current.extend(location),
    new maplibregl.LngLatBounds(locations[0], locations[0]),
  );
  map.fitBounds(bounds, { padding: 48, maxZoom: 12, duration: 500 });
}

async function getIncidents(
  filters: Filters,
  page: number,
  pageSize = 12,
): Promise<IncidentPage> {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (filters.district) params.set("district", filters.district);
  if (filters.municipality) params.set("municipality", filters.municipality);
  if (filters.ward) params.set("ward", filters.ward);
  if (filters.locality) params.set("locality", filters.locality);
  if (filters.category) params.set("category", filters.category);
  if (filters.lifecycleStatus) {
    params.set("lifecycle_status", filters.lifecycleStatus);
  }

  const response = await fetch(`${API_URL}/incidents?${params}`);
  if (!response.ok) {
    throw new Error("Unable to load incidents");
  }
  return response.json() as Promise<IncidentPage>;
}

function moderationLabel(status: Incident["moderation_status"]) {
  if (status === "pending") return "Community report";
  return status === "verified" ? "Verified" : "Resolved";
}

export default function ExplorePage() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [searchLocation, setSearchLocation] = useState("");
  const [searchError, setSearchError] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<{
    src: string;
    alt: string;
  } | null>(null);
  const [page, setPage] = useState(1);
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const currentLocationMarker = useRef<maplibregl.Marker | null>(null);
  const [mapError, setMapError] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [locating, setLocating] = useState(false);

  const incidents = useQuery({
    queryKey: ["incidents", filters, page],
    queryFn: () => getIncidents(filters, page),
  });

  const mapIncidents = useQuery({
    queryKey: ["incident-map", filters],
    queryFn: () => getIncidents(filters, 1, 100),
  });

  const mapAreaQuery = useQuery({
    queryKey: ["explore-map-area", searchLocation],
    enabled: Boolean(searchLocation),
    retry: false,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        q: `${searchLocation}, Nepal`,
        format: "jsonv2",
        limit: "1",
        polygon_geojson: "1",
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`,
        { signal, headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error("Location search failed");
      const results = (await response.json()) as NominatimResult[];
      return results[0] ? getMapArea(results[0], searchLocation) : null;
    },
  });

  useEffect(() => {
    if (!mapContainer.current || map.current) return;
    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [85.324, 27.7172],
      zoom: 6,
    });
    map.current.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    map.current.on("error", () => setMapError(true));
    return () => {
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      currentLocationMarker.current?.remove();
      currentLocationMarker.current = null;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const currentMap = map.current;
    if (!currentMap) return;
    markers.current.forEach((marker) => marker.remove());
    markers.current = [];
    const locatedIncidents: Incident[] = [];
    for (const incident of mapIncidents.data?.items ?? []) {
      if (incident.latitude === null || incident.longitude === null) continue;
      const latitude = Number(incident.latitude);
      const longitude = Number(incident.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
      const category =
        categoryMarkers[incident.category] ?? categoryMarkers.other;
      const markerElement = document.createElement("button");
      markerElement.type = "button";
      markerElement.setAttribute(
        "aria-label",
        `Open ${category.label} report: ${incident.title}`,
      );
      markerElement.title = `${category.label}: ${incident.title}`;
      markerElement.style.display = "grid";
      markerElement.style.placeItems = "center";
      markerElement.style.width = "34px";
      markerElement.style.height = "34px";
      markerElement.style.border = "2px solid white";
      markerElement.style.borderRadius = "50%";
      markerElement.style.backgroundColor = category.color;
      markerElement.style.boxShadow = "0 1px 5px #0f172a66";
      markerElement.style.color = "white";
      markerElement.style.cursor = "pointer";
      markerElement.style.fontSize = "17px";
      markerElement.style.fontWeight = "700";
      markerElement.style.padding = "0";
      markerElement.style.appearance = "none";
      const markerSymbol = document.createElement("span");
      markerSymbol.style.display = "grid";
      markerSymbol.style.width = "100%";
      markerSymbol.style.height = "100%";
      markerSymbol.style.placeItems = "center";
      markerSymbol.style.transition = "transform 160ms ease";
      markerElement.addEventListener("mouseenter", () => {
        markerSymbol.style.transform = "scale(1.12)";
        markerElement.style.boxShadow = "0 3px 10px #0f172a66";
      });
      markerElement.addEventListener("mouseleave", () => {
        markerSymbol.style.transform = "scale(1)";
        markerElement.style.boxShadow = "0 1px 5px #0f172a66";
      });
      markerSymbol.textContent = category.symbol;
      markerElement.append(markerSymbol);

      const popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 20,
      }).setText(incident.title);
      markerElement.addEventListener("mouseenter", () => {
        popup.setLngLat([longitude, latitude]).addTo(currentMap);
      });
      markerElement.addEventListener("mouseleave", () => popup.remove());
      markerElement.addEventListener("focus", () => {
        popup.setLngLat([longitude, latitude]).addTo(currentMap);
      });
      markerElement.addEventListener("blur", () => popup.remove());
      markerElement.addEventListener("click", () =>
        navigate(`/incidents/${incident.id}`),
      );

      const marker = new maplibregl.Marker({
        element: markerElement,
        anchor: "center",
      })
        .setLngLat([longitude, latitude])
        .addTo(currentMap);
      markers.current.push(marker);
      locatedIncidents.push(incident);
    }

    if (filters.district) {
      if (mapAreaQuery.data) {
        displayMapArea(currentMap, mapAreaQuery.data);
      } else {
        focusOnIncidentMarkers(currentMap, locatedIncidents);
      }
    }
  }, [filters.district, mapAreaQuery.data, mapIncidents.data, navigate]);

  function submitLocationSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseLocationSearch(searchText);
    setSearchError(parsed.error);
    if (parsed.error) return;

    setFilters(parsed.filters);
    setPage(1);
    const locationParts = [
      parsed.filters.municipality,
      parsed.filters.district,
    ].filter(Boolean);
    setSearchLocation(locationParts.join(", "));
  }

  function clearLocationSearch() {
    setSearchText("");
    setFilters(emptyFilters);
    setSearchLocation("");
    setSearchError("");
    setPage(1);
    const currentMap = map.current;
    if (!currentMap) return;
    const areaSource = currentMap.getSource("search-area");
    if (areaSource instanceof maplibregl.GeoJSONSource) {
      areaSource.setData({ type: "FeatureCollection", features: [] });
    }
    currentMap.easeTo({ center: [85.324, 27.7172], zoom: 6, duration: 500 });
  }

  function showCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationStatus("Location access is not supported by this browser.");
      return;
    }

    setLocating(true);
    setLocationStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const currentMap = map.current;
        if (!currentMap) {
          setLocationStatus("The map is not ready yet. Please try again.");
          setLocating(false);
          return;
        }

        const coordinates: [number, number] = [
          coords.longitude,
          coords.latitude,
        ];
        if (currentLocationMarker.current) {
          currentLocationMarker.current.setLngLat(coordinates);
        } else {
          currentLocationMarker.current = new maplibregl.Marker({
            color: "#2563eb",
          })
            .setLngLat(coordinates)
            .addTo(currentMap);
        }
        currentMap.flyTo({ center: coordinates, zoom: 15, duration: 700 });
        setLocationStatus("Your location is shown on the map.");
        setLocating(false);
      },
      () => {
        setLocationStatus(
          "Location access was denied or unavailable. Check your browser permission and try again.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">Explore</h1>

      <section
        aria-label="Incident map"
        className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm"
      >
        <form
          onSubmit={submitLocationSearch}
          aria-label="Search incidents by location"
          className="flex gap-2 border-b border-[var(--color-border)] p-3"
        >
          <label htmlFor="location-search" className="sr-only">
            District or ward and district
          </label>
          <input
            id="location-search"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value);
              setSearchError("");
            }}
            placeholder="District or ward + district"
            className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-white px-3 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
          />
          <button
            type="submit"
            className="flex h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 font-semibold text-white transition-colors duration-200 hover:bg-teal-800"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
            Search
          </button>
          {searchText && (
            <button
              type="button"
              onClick={clearLocationSearch}
              aria-label="Clear location search"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-[var(--color-border)] text-slate-600 transition-colors duration-200 hover:bg-slate-50"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </form>

        {searchError && (
          <p role="alert" className="px-4 pt-3 text-sm text-red-700">
            {searchError}
          </p>
        )}
        <div className="relative">
          <div
            ref={mapContainer}
            className="h-[min(70vh,620px)] min-h-80 w-full bg-slate-100"
            aria-label="Map of incidents"
          />
          <button
            type="button"
            onClick={showCurrentLocation}
            disabled={locating}
            aria-label="Show my location"
            title="Show my location"
            className="absolute bottom-10 right-3 z-10 grid h-10 w-10 place-items-center rounded-md border border-slate-300 bg-white text-slate-700 shadow-md transition-colors duration-200 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            <LocateFixed aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        {locationStatus && (
          <p
            role="status"
            className="px-4 py-2 text-sm text-[var(--color-muted)]"
          >
            {locationStatus}
          </p>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--color-border)] px-4 py-3">
          {Object.entries(categoryMarkers).map(([category, details]) => (
            <span
              key={category}
              className="inline-flex items-center gap-2 text-xs text-slate-700"
            >
              <span
                aria-hidden="true"
                className="grid h-6 w-6 place-items-center rounded-full text-white"
                style={{ backgroundColor: details.color }}
              >
                {details.symbol}
              </span>
              {details.label}
            </span>
          ))}
        </div>
        {(mapError || mapIncidents.isError) && (
          <p
            role="status"
            className="px-4 pb-3 text-sm text-[var(--color-muted)]"
          >
            Map unavailable.
          </p>
        )}
        {mapAreaQuery.isFetching && (
          <p
            role="status"
            className="px-4 pb-3 text-sm text-[var(--color-muted)]"
          >
            Finding area…
          </p>
        )}
        {searchLocation && mapAreaQuery.isSuccess && !mapAreaQuery.data && (
          <p
            role="status"
            className="px-4 pb-3 text-sm text-[var(--color-muted)]"
          >
            Location not found.
          </p>
        )}
        {searchLocation && mapAreaQuery.isError && (
          <p
            role="status"
            className="px-4 pb-3 text-sm text-[var(--color-muted)]"
          >
            Location search unavailable.
          </p>
        )}
      </section>

      <section aria-labelledby="reports-heading" aria-live="polite">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="reports-heading" className="text-xl font-semibold">
            Reports
          </h2>
          {incidents.data && (
            <span className="text-sm text-[var(--color-muted)]">
              {incidents.data.total}
            </span>
          )}
        </div>
        {incidents.isLoading ? (
          <p role="status" className="text-sm text-[var(--color-muted)]">
            Loading incidents…
          </p>
        ) : incidents.isError || !incidents.data ? (
          <p role="alert" className="text-sm text-red-700">
            Incidents could not be loaded.
          </p>
        ) : incidents.data.items.length === 0 ? (
          <div className="rounded-lg border border-[var(--color-border)] bg-white px-4 py-5 text-sm text-[var(--color-muted)]">
            No reports found.
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--color-border)] overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
              {incidents.data.items.map((incident) => (
                <article
                  key={incident.id}
                  className="flex items-center justify-between gap-4 px-4 py-4 transition-colors duration-200 hover:bg-slate-50"
                >
                  <Link
                    to={`/incidents/${incident.id}`}
                    className="min-w-0 flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <div>
                      <h2 className="font-semibold">{incident.title}</h2>
                      <p className="mt-1 text-sm text-[var(--color-muted)]">
                        {incident.category} · {incident.locality}, ward{" "}
                        {incident.ward} ·{" "}
                        {englishMunicipalityName(
                          incident.district,
                          incident.municipality,
                        )}
                        , {englishDistrictName(incident.district)}
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`rounded px-2 py-1 text-xs font-semibold ${
                        incident.moderation_status === "pending"
                          ? "bg-amber-100 text-amber-900"
                          : incident.moderation_status === "verified"
                            ? "bg-teal-100 text-teal-900"
                            : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {moderationLabel(incident.moderation_status)}
                    </span>
                    {incident.media_preview?.kind === "video" ? (
                      <Link
                        to={`/incidents/${incident.id}`}
                        aria-label={`Open report with video: ${incident.title}`}
                        className="block h-16 w-20 overflow-hidden rounded border border-[var(--color-border)] bg-slate-100 transition-shadow duration-200 hover:shadow-md"
                      >
                        <video
                          muted
                          playsInline
                          preload="metadata"
                          src={resolveMediaUrl(incident.media_preview.url)}
                          className="h-full w-full object-cover"
                        />
                      </Link>
                    ) : incident.media_preview ? (
                      <button
                        type="button"
                        onClick={() => {
                          const preview = incident.media_preview;
                          if (!preview) return;
                          setSelectedPhoto({
                            src: resolveMediaUrl(preview.url),
                            alt: preview.original_name,
                          });
                        }}
                        aria-label={`Open photo: ${incident.media_preview.original_name}`}
                        className="block h-16 w-20 overflow-hidden rounded border border-[var(--color-border)] bg-slate-100 transition-shadow duration-200 hover:shadow-md"
                      >
                        <img
                          src={resolveMediaUrl(incident.media_preview.url)}
                          alt={incident.media_preview.original_name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>

            {incidents.data.total_pages > 1 && (
              <nav
                aria-label="Incident pagination"
                className="mt-5 flex items-center justify-between"
              >
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className="flex h-10 items-center gap-2 rounded border border-[var(--color-border)] bg-white px-3 transition-colors duration-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Previous
                </button>
                <span className="text-sm text-[var(--color-muted)]">
                  Page {incidents.data.page} of {incidents.data.total_pages}
                </span>
                <button
                  type="button"
                  disabled={page >= incidents.data.total_pages}
                  onClick={() => setPage((current) => current + 1)}
                  className="flex h-10 items-center gap-2 rounded border border-[var(--color-border)] bg-white px-3 transition-colors duration-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </section>
      {selectedPhoto && (
        <PhotoLightbox
          src={selectedPhoto.src}
          alt={selectedPhoto.alt}
          onClose={() => setSelectedPhoto(null)}
        />
      )}
    </div>
  );
}
