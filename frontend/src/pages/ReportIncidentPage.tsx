import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import * as maplibregl from "maplibre-gl";
import { Plus } from "lucide-react";
import NepalLocationFields from "../components/NepalLocationFields";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

const reportSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().min(20).max(5000),
  category: z.enum([
    "electricity",
    "water",
    "road",
    "landslide",
    "internet",
    "construction",
    "other",
  ]),
  district: z.string().min(2).max(100),
  municipality: z.string().min(2).max(100),
  ward: z
    .string()
    .min(1)
    .refine((value) => {
      const ward = Number(value);
      return Number.isInteger(ward) && ward >= 1 && ward <= 33;
    }, "Ward must be a whole number from 1 to 33"),
  locality: z.string().min(2).max(200),
  latitude: z
    .string()
    .optional()
    .refine(
      (value) => !value || (Number(value) >= -90 && Number(value) <= 90),
      "Latitude must be from -90 to 90",
    ),
  longitude: z
    .string()
    .optional()
    .refine(
      (value) => !value || (Number(value) >= -180 && Number(value) <= 180),
      "Longitude must be from -180 to 180",
    ),
});

type ReportForm = z.infer<typeof reportSchema>;

export default function ReportIncidentPage() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaSelectionError, setMediaSelectionError] = useState("");
  const [createdIncidentId, setCreatedIncidentId] = useState<string | null>(
    null,
  );
  const [submittedIncidentId, setSubmittedIncidentId] = useState<string | null>(
    null,
  );
  const mediaPreviews = useMemo(
    () =>
      mediaFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [mediaFiles],
  );
  useEffect(
    () => () => mediaPreviews.forEach(({ url }) => URL.revokeObjectURL(url)),
    [mediaPreviews],
  );
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ReportForm>({
    resolver: zodResolver(reportSchema),
  });
  const selectedDistrict = useWatch({ control, name: "district" }) ?? "";
  const selectedMunicipality =
    useWatch({ control, name: "municipality" }) ?? "";
  const selectedWard = useWatch({ control, name: "ward" }) ?? "";

  async function submitReport(values: ReportForm) {
    let incidentId = createdIncidentId;
    if (!incidentId) {
      const payload = {
        ...values,
        ward: Number(values.ward),
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
      };
      let response: Response;
      try {
        response = await fetch(`${API_URL}/incidents`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        setError("root", {
          message:
            "The server could not be reached. Your report was not confirmed.",
        });
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          detail?: string | { message?: string; next_allowed_at?: string };
        };
        const detail = body.detail;
        let message =
          typeof detail === "string"
            ? detail
            : typeof detail === "object" && detail.message
              ? detail.message
              : "The report could not be submitted. Check the fields and try again.";
        if (response.status === 429 && typeof detail === "object") {
          const nextAllowedAt = detail.next_allowed_at
            ? new Date(detail.next_allowed_at)
            : null;
          if (nextAllowedAt && !Number.isNaN(nextAllowedAt.getTime())) {
            message += ` You can report again after ${nextAllowedAt.toLocaleString()}.`;
          }
        }
        setError("root", {
          message,
        });
        return;
      }

      const incident = (await response.json()) as { id: string };
      incidentId = incident.id;
      setCreatedIncidentId(incident.id);
    }

    if (mediaFiles.length > 0) {
      const form = new FormData();
      mediaFiles.slice(0, 10).forEach((file) => form.append("files", file));
      let upload: Response;
      try {
        upload = await fetch(`${API_URL}/incidents/${incidentId}/media`, {
          method: "POST",
          credentials: "include",
          body: form,
        });
      } catch {
        setError("root", {
          message:
            "Your report was created, but media could not be reached. Retry to upload the selected files without creating a duplicate report.",
        });
        return;
      }
      if (!upload.ok) {
        setError("root", {
          message:
            "Your report was created, but the media upload failed. Retry to upload the selected files without creating a duplicate report.",
        });
        return;
      }
    }
    setSubmittedIncidentId(incidentId);
  }

  const setPinnedLocation = useCallback((lat: number, lng: number) => {
    setLatitude(lat.toFixed(6));
    setLongitude(lng.toFixed(6));
    if (!map.current) return;
    if (marker.current) marker.current.setLngLat([lng, lat]);
    else
      marker.current = new maplibregl.Marker()
        .setLngLat([lng, lat])
        .addTo(map.current);
    setLocationStatus("Location pinned on the map.");
  }, []);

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
    map.current.on("click", (event) => {
      setPinnedLocation(event.lngLat.lat, event.lngLat.lng);
    });
    map.current.on("error", () => {
      setLocationStatus("The map could not be loaded. Check your connection.");
    });
    return () => {
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, [setPinnedLocation]);

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationStatus("Location access is not supported by this browser.");
      return;
    }
    setLocationStatus("Waiting for location permission…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setPinnedLocation(lat, lng);
        map.current?.flyTo({ center: [lng, lat], zoom: 16 });
      },
      () => setLocationStatus("Location access was denied or unavailable."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function selectMedia(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length > 10) {
      setMediaSelectionError("Choose no more than 10 files.");
      event.target.value = "";
      return;
    }
    setMediaSelectionError("");
    setMediaFiles(selected);
  }

  function startAnotherReport() {
    setSubmittedIncidentId(null);
    setCreatedIncidentId(null);
    setMediaFiles([]);
    setMediaSelectionError("");
    setLatitude("");
    setLongitude("");
    setLocationStatus("");
    if (marker.current) {
      marker.current.remove();
      marker.current = null;
    }
    reset();
    clearErrors();
  }

  if (submittedIncidentId) {
    return (
      <section
        aria-labelledby="report-submitted-heading"
        className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <p role="status" className="text-sm font-semibold text-emerald-800">
          Report submitted
        </p>
        <h1
          id="report-submitted-heading"
          className="mt-2 text-2xl font-semibold"
        >
          Thanks for helping your community
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
          {mediaFiles.length > 0
            ? "Your report and media were received."
            : "Your report was received."}{" "}
          It is pending administrator review and will appear publicly after
          verification.
        </p>
        <p className="mt-4 break-all text-xs text-[var(--color-muted)]">
          Reference: {submittedIncidentId}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={startAnotherReport}
            className="h-10 rounded bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Submit another report
          </button>
          <Link
            to="/incidents"
            className="inline-flex h-10 items-center rounded border border-[var(--color-border)] px-4 text-sm font-semibold hover:bg-slate-50"
          >
            Explore verified reports
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="border-b border-[var(--color-border)] pb-5">
        <p className="text-sm font-semibold text-teal-800">Community report</p>
        <h1 className="mt-1 text-3xl font-semibold">Report an incident</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Provide accurate, current information. Do not use this form for
          emergencies.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(submitReport)}
        className="mt-6 space-y-5"
        noValidate
      >
        {[
          ["title", "Title", "text", "Short, specific incident title"],
          ["locality", "Locality", "text", "Neighborhood or place name"],
        ].map(([name, label, type, placeholder]) => (
          <div key={name}>
            <label htmlFor={name} className="mb-1 block text-sm font-semibold">
              {label}
            </label>
            <input
              id={name}
              type={type}
              placeholder={placeholder}
              {...register(name as keyof ReportForm)}
              className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
              aria-invalid={Boolean(errors[name as keyof ReportForm])}
            />
            {errors[name as keyof ReportForm] && (
              <p className="mt-1 text-sm text-red-700">
                {String(errors[name as keyof ReportForm]?.message)}
              </p>
            )}
          </div>
        ))}

        <div className="grid gap-5 sm:grid-cols-2">
          <NepalLocationFields
            idPrefix="report"
            district={selectedDistrict}
            municipality={selectedMunicipality}
            ward={selectedWard}
            onChange={(field, value) => {
              setValue(field, value, { shouldDirty: true });
              clearErrors(field);
            }}
            errors={{
              district: errors.district?.message,
              municipality: errors.municipality?.message,
              ward: errors.ward?.message,
            }}
          />
        </div>

        <div>
          <label
            htmlFor="description"
            className="mb-1 block text-sm font-semibold"
          >
            Description
          </label>
          <textarea
            id="description"
            rows={5}
            {...register("description")}
            className="w-full rounded border border-[var(--color-border)] bg-white px-3 py-2 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description && (
            <p className="mt-1 text-sm text-red-700">
              {errors.description.message}
            </p>
          )}
        </div>

        <div>
          <div>
            <label
              htmlFor="category"
              className="mb-1 block text-sm font-semibold"
            >
              Category
            </label>
            <select
              id="category"
              {...register("category")}
              className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
              aria-invalid={Boolean(errors.category)}
            >
              <option value="">Select a category</option>
              <option value="electricity">Electricity</option>
              <option value="water">Water</option>
              <option value="road">Road</option>
              <option value="landslide">Landslide</option>
              <option value="internet">Internet</option>
              <option value="construction">Construction</option>
              <option value="other">Other</option>
            </select>
            {errors.category && (
              <p className="mt-1 text-sm text-red-700">
                {errors.category.message}
              </p>
            )}
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Incident location</legend>
          <p className="text-sm text-[var(--color-muted)]">
            Use your location or click anywhere on the OpenStreetMap map to pin
            the exact incident location.
          </p>
          <button
            type="button"
            onClick={useCurrentLocation}
            className="h-10 rounded border border-[var(--color-border)] bg-white px-4 text-sm font-semibold hover:bg-slate-50"
          >
            Use my current location
          </button>
          <div
            ref={mapContainer}
            className="h-72 w-full overflow-hidden rounded border border-[var(--color-border)]"
            aria-label="OpenStreetMap incident location picker"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="latitude" className="mb-1 block text-sm">
                Latitude
              </label>
              <input
                id="latitude"
                value={latitude}
                readOnly
                className="h-11 w-full rounded border border-[var(--color-border)] bg-slate-50 px-3"
              />
            </div>
            <div>
              <label htmlFor="longitude" className="mb-1 block text-sm">
                Longitude
              </label>
              <input
                id="longitude"
                value={longitude}
                readOnly
                className="h-11 w-full rounded border border-[var(--color-border)] bg-slate-50 px-3"
              />
            </div>
          </div>
          {locationStatus && (
            <p role="status" className="text-sm text-[var(--color-muted)]">
              {locationStatus}
            </p>
          )}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Photos and videos</legend>
          <p className="text-sm text-[var(--color-muted)]">
            Upload up to 10 photos or videos. Photos: 15 MB each. Videos: 100 MB
            each. Supported formats: JPEG, PNG, WebP, GIF, HEIC, HEIF, MP4,
            WebM, QuickTime, and M4V.
          </p>
          <label
            htmlFor="mediaFiles"
            className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-teal-700 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-100 focus-within:ring-2 focus-within:ring-teal-600"
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            Choose photos or videos (up to 10)
            <input
              id="mediaFiles"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime,video/x-m4v"
              multiple
              onChange={selectMedia}
              className="sr-only"
            />
          </label>
          {mediaSelectionError && (
            <p role="alert" className="text-sm text-red-700">
              {mediaSelectionError}
            </p>
          )}
          {mediaPreviews.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {mediaPreviews.map(({ file, url }) => (
                <li
                  key={`${file.name}-${file.lastModified}`}
                  className="overflow-hidden rounded border border-[var(--color-border)] bg-white"
                >
                  {file.type.startsWith("video/") ? (
                    <video
                      controls
                      preload="metadata"
                      src={url}
                      className="h-48 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={url}
                      alt={`Preview of ${file.name}`}
                      className="h-48 w-full object-contain"
                    />
                  )}
                  <p className="truncate px-3 py-2 text-sm">{file.name}</p>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {errors.root && (
          <p role="alert" className="text-sm text-red-700">
            {errors.root.message}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 rounded bg-teal-700 px-5 font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? "Submitting…"
            : createdIncidentId
              ? "Retry media upload"
              : "Submit report"}
        </button>
      </form>
    </div>
  );
}
