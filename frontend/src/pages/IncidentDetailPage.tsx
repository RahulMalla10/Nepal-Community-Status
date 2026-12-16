import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock, MapPin } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import PhotoLightbox from "../components/PhotoLightbox";
import { resolveMediaUrl } from "../lib/mediaUrl";
import {
  englishDistrictName,
  englishMunicipalityName,
} from "../data/nepalAdministrativeAreas";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

type IncidentUpdate = {
  id: string;
  user_id: string;
  previous_status: string;
  new_status: string;
  reason: string;
  created_at: string;
};

type IncidentDetail = {
  id: string;
  title: string;
  description: string;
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
  created_at: string;
  updated_at: string;
  updates: IncidentUpdate[];
  confirmation_count: number;
  media: Array<{
    id: string;
    kind: string;
    url: string;
    content_type: string;
    original_name: string;
  }>;
};

async function getIncident(id: string): Promise<IncidentDetail> {
  const response = await fetch(`${API_URL}/incidents/${id}`);
  if (response.status === 404) {
    throw new Error("Incident not found");
  }
  if (!response.ok) {
    throw new Error("Unable to load incident details");
  }
  return response.json() as Promise<IncidentDetail>;
}

function formatStatus(status: string) {
  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function moderationLabel(status: IncidentDetail["moderation_status"]) {
  if (status === "pending") return "Community report";
  return status === "verified" ? "Verified" : "Resolved";
}

export default function IncidentDetailPage() {
  const { incidentId } = useParams();
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<{
    src: string;
    alt: string;
  } | null>(null);
  const incident = useQuery({
    queryKey: ["incident", incidentId],
    queryFn: () => getIncident(incidentId ?? ""),
    enabled: Boolean(incidentId),
  });

  useEffect(() => {
    const data = incident.data;
    if (
      !mapContainer.current ||
      map.current ||
      !data?.latitude ||
      !data.longitude
    ) {
      return;
    }
    const lat = Number(data.latitude);
    const lng = Number(data.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [lng, lat],
      zoom: 15,
    });
    new maplibregl.Marker({ color: "#0f766e" })
      .setLngLat([lng, lat])
      .addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, [incident.data]);

  if (incident.isLoading) {
    return (
      <p role="status" className="text-sm text-[var(--color-muted)]">
        Loading incident…
      </p>
    );
  }

  if (incident.isError) {
    return (
      <section role="alert">
        <h1 className="text-2xl font-semibold">Incident unavailable</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          {incident.error.message}
        </p>
        <Link
          to="/incidents"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-teal-800"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to incidents
        </Link>
      </section>
    );
  }

  const data = incident.data;

  return (
    <div className="space-y-7">
      <Link
        to="/incidents"
        className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Back to incidents
      </Link>

      <header className="border-b border-[var(--color-border)] pb-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded bg-slate-100 px-2 py-1 font-semibold">
            {data.category}
          </span>
          <span
            className={`rounded px-2 py-1 font-semibold ${
              data.moderation_status === "pending"
                ? "bg-amber-100 text-amber-900"
                : data.moderation_status === "verified"
                  ? "bg-teal-100 text-teal-900"
                  : "bg-slate-100 text-slate-800"
            }`}
          >
            {moderationLabel(data.moderation_status)}
          </span>
        </div>
        <h1 className="mt-3 text-3xl font-semibold">{data.title}</h1>
        <p className="mt-3 text-[var(--color-muted)]">{data.description}</p>
      </header>

      <dl className="grid gap-5 sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-2 text-sm font-semibold">
            <MapPin aria-hidden="true" className="h-4 w-4" />
            Location
          </dt>
          <dd className="mt-1 text-sm text-[var(--color-muted)]">
            {data.locality}, ward {data.ward},{" "}
            {englishMunicipalityName(data.district, data.municipality)},{" "}
            {englishDistrictName(data.district)}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-2 text-sm font-semibold">
            <Clock aria-hidden="true" className="h-4 w-4" />
            Activity
          </dt>
          <dd className="mt-1 text-sm text-[var(--color-muted)]">
            Reported {new Date(data.created_at).toLocaleString()}
            <br />
            Updated {new Date(data.updated_at).toLocaleString()}
          </dd>
        </div>
      </dl>

      <section aria-labelledby="verification-heading">
        <h2 id="verification-heading" className="text-xl font-semibold">
          Verification
        </h2>
        <p className="mt-2 font-medium">
          {formatStatus(data.verification_status)}
        </p>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {data.confirmation_count}{" "}
          {data.confirmation_count === 1 ? "confirmation" : "confirmations"}
        </p>
      </section>

      <section aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="text-xl font-semibold">
          Incident history
        </h2>
        {data.updates.length === 0 ? (
          <p className="mt-3 border-l-4 border-slate-300 bg-white px-4 py-3 text-sm text-[var(--color-muted)]">
            No lifecycle changes have been recorded.
          </p>
        ) : (
          <ol className="mt-4 space-y-4 border-l border-[var(--color-border)] pl-5">
            {data.updates.map((update) => (
              <li key={update.id} className="relative">
                <span className="absolute -left-[26px] mt-1 h-2.5 w-2.5 rounded-full bg-teal-700" />
                <p className="font-medium">
                  {formatStatus(update.previous_status)} →{" "}
                  {formatStatus(update.new_status)}
                </p>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  {update.reason}
                </p>
                <time className="mt-1 block text-xs text-[var(--color-muted)]">
                  {new Date(update.created_at).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>

      {data.latitude && data.longitude && (
        <section aria-labelledby="map-heading">
          <h2 id="map-heading" className="text-xl font-semibold">
            Incident location
          </h2>
          <div
            ref={mapContainer}
            className="mt-3 h-80 w-full overflow-hidden rounded border border-[var(--color-border)]"
            aria-label="OpenStreetMap location of the incident"
          />
        </section>
      )}

      {data.media.length > 0 && (
        <section aria-labelledby="media-heading">
          <h2 id="media-heading" className="text-xl font-semibold">
            Photos and videos
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {data.media.map((item) =>
              item.kind === "video" ? (
                <video
                  key={item.id}
                  controls
                  preload="metadata"
                  className="w-full rounded border border-[var(--color-border)]"
                  src={resolveMediaUrl(item.url)}
                />
              ) : (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setSelectedPhoto({
                      src: resolveMediaUrl(item.url),
                      alt: item.original_name,
                    })
                  }
                  aria-label={`Open photo: ${item.original_name}`}
                  className="overflow-hidden rounded border border-[var(--color-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  <img
                    src={resolveMediaUrl(item.url)}
                    alt={item.original_name}
                    className="h-64 w-full object-cover"
                  />
                </button>
              ),
            )}
          </div>
        </section>
      )}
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
