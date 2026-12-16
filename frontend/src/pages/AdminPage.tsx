import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, History, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as maplibregl from "maplibre-gl";
import AccountSettings from "../components/AccountSettings";
import PhotoLightbox from "../components/PhotoLightbox";
import SignOutButton from "../components/SignOutButton";
import {
  englishDistrictName,
  englishMunicipalityName,
} from "../data/nepalAdministrativeAreas";
import { resolveMediaUrl } from "../lib/mediaUrl";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

type ModerationStatus = "pending" | "verified" | "resolved";
type StatusFilter = ModerationStatus | "all";

type AdminIncident = {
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
  moderation_status: ModerationStatus;
  reporter_type: "anonymous" | "registered";
  reporter_reference: string;
  created_at: string;
  updated_at: string;
};

type AdminIncidentPage = {
  items: AdminIncident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

type AdminIncidentDetail = AdminIncident & {
  verified_by_id: string | null;
  verified_at: string | null;
  resolved_by_id: string | null;
  resolved_at: string | null;
  updates: Array<{
    id: string;
    previous_status: string;
    new_status: string;
    reason: string;
    created_at: string;
  }>;
  confirmation_count: number;
  media: Array<{
    id: string;
    kind: string;
    url: string;
    content_type: string;
    original_name: string;
  }>;
};

type DashboardStats = {
  total_reports: number;
  pending_incidents: number;
  verified_incidents: number;
  resolved_incidents: number;
  reports_submitted_today: number;
};

type AuditLog = {
  id: string;
  admin_user_id: string | null;
  incident_id: string;
  action: string;
  previous_status: string;
  new_status: string;
  note: string | null;
  created_at: string;
};

type AuditLogPage = {
  items: AuditLog[];
  total: number;
  page: number;
  page_size: number;
};

const statusNames: Record<StatusFilter, string> = {
  pending: "Community report",
  verified: "Verified",
  resolved: "Resolved",
  all: "All reports",
};

const navigation = [
  { view: "dashboard", label: "Dashboard", icon: ShieldCheck },
  { view: "all", label: "All reports", icon: FileText },
] as const;

function isStatusFilter(value: string | null): value is StatusFilter {
  return (
    value === "all" ||
    value === "pending" ||
    value === "verified" ||
    value === "resolved"
  );
}

function formatStatus(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function moderationLabel(value: ModerationStatus) {
  if (value === "pending") return "Community report";
  return formatStatus(value);
}

function LocationMap({
  latitude,
  longitude,
}: {
  latitude: string;
  longitude: string;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const map = new maplibregl.Map({
      container: container.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [lng, lat],
      zoom: 14,
    });
    new maplibregl.Marker({ color: "#0f766e" })
      .setLngLat([lng, lat])
      .addTo(map);
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    return () => map.remove();
  }, [latitude, longitude]);

  return (
    <div
      ref={container}
      className="h-64 overflow-hidden rounded-lg border border-[var(--color-border)] bg-slate-100"
      aria-label="Incident location map"
    />
  );
}

function IncidentReview({
  incidentId,
  onClose,
}: {
  incidentId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [updating, setUpdating] = useState(false);
  const [confirmationStatus, setConfirmationStatus] = useState<
    "verified" | "resolved" | null
  >(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);
  const query = useQuery({
    queryKey: ["admin-incident", incidentId],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/admin/incidents/${incidentId}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load report");
      return response.json() as Promise<AdminIncidentDetail>;
    },
  });

  async function changeStatus(newStatus: "verified" | "resolved") {
    setMessage("");
    setUpdating(true);
    try {
      const response = await fetch(
        `${API_URL}/admin/incidents/${incidentId}/status`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ new_status: newStatus, note: note || null }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          detail?: string;
        };
        setMessage(body.detail ?? "Status update failed. Please retry.");
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-incident"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-incidents"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-audit"] }),
      ]);
      setMessage(`Report ${newStatus}.`);
    } catch {
      setMessage(
        "The server could not be reached. The change was not confirmed.",
      );
    } finally {
      setUpdating(false);
    }
  }

  function confirmStatusChange() {
    if (!confirmationStatus || updating) return;
    const newStatus = confirmationStatus;
    setConfirmationStatus(null);
    void changeStatus(newStatus);
  }

  return (
    <section
      aria-labelledby="review-heading"
      className="mt-6 space-y-5 rounded-xl border border-[var(--color-border)] bg-white p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[var(--color-muted)]">Report review</p>
          <h2 id="review-heading" className="text-xl font-semibold">
            {query.data?.title ?? "Incident details"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-[var(--color-border)] px-3 py-2 text-sm transition-colors duration-200 hover:bg-slate-50"
        >
          Close
        </button>
      </div>

      {query.isLoading ? (
        <p role="status" className="text-sm text-[var(--color-muted)]">
          Loading report…
        </p>
      ) : query.isError || !query.data ? (
        <p role="alert" className="text-sm text-red-700">
          Report details could not be loaded.
        </p>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-semibold">Description</dt>
                <dd className="mt-1 text-[var(--color-muted)]">
                  {query.data.description}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Category and status</dt>
                <dd className="mt-1 text-[var(--color-muted)]">
                  {query.data.category} ·{" "}
                  {formatStatus(query.data.moderation_status)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Location</dt>
                <dd className="mt-1 text-[var(--color-muted)]">
                  {query.data.locality}, ward {query.data.ward},{" "}
                  {englishMunicipalityName(
                    query.data.district,
                    query.data.municipality,
                  )}
                  , {englishDistrictName(query.data.district)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Reporter</dt>
                <dd className="mt-1 break-all text-[var(--color-muted)]">
                  {formatStatus(query.data.reporter_type)} ·{" "}
                  {query.data.reporter_reference}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Submitted</dt>
                <dd className="mt-1 text-[var(--color-muted)]">
                  {new Date(query.data.created_at).toLocaleString()}
                </dd>
              </div>
            </dl>

            {query.data.latitude && query.data.longitude ? (
              <LocationMap
                latitude={query.data.latitude}
                longitude={query.data.longitude}
              />
            ) : (
              <p className="rounded-lg border border-[var(--color-border)] p-4 text-sm text-[var(--color-muted)]">
                No map pin was submitted.
              </p>
            )}
          </div>

          {query.data.media.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {query.data.media.map((item) =>
                item.kind === "video" ? (
                  <video
                    key={item.id}
                    controls
                    preload="metadata"
                    className="max-h-64 w-full rounded border border-[var(--color-border)]"
                    src={resolveMediaUrl(item.url)}
                  />
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setPhoto({
                        src: resolveMediaUrl(item.url),
                        alt: item.original_name,
                      })
                    }
                    className="overflow-hidden rounded border border-[var(--color-border)]"
                    aria-label={`Open photo: ${item.original_name}`}
                  >
                    <img
                      src={resolveMediaUrl(item.url)}
                      alt={item.original_name}
                      className="h-48 w-full object-cover"
                    />
                  </button>
                ),
              )}
            </div>
          )}

          <div>
            <h3 className="font-semibold">Report history</h3>
            {query.data.updates.length === 0 ? (
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                No status changes.
              </p>
            ) : (
              <ol className="mt-2 space-y-2 text-sm">
                {query.data.updates.map((update) => (
                  <li key={update.id}>
                    {formatStatus(update.previous_status)} →{" "}
                    {formatStatus(update.new_status)} · {update.reason}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {query.data.moderation_status !== "resolved" && (
            <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor={`moderation-note-${incidentId}`}
                  className="mb-1 block text-sm font-medium"
                >
                  Note (optional)
                </label>
                <textarea
                  id={`moderation-note-${incidentId}`}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={2000}
                  className="w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
                />
              </div>
              {query.data.moderation_status === "pending" ? (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setConfirmationStatus("verified")}
                  className="h-10 rounded-lg bg-teal-700 px-4 font-semibold text-white transition-colors duration-200 hover:bg-teal-800 disabled:opacity-50"
                >
                  {updating ? "Saving…" : "Verify report"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setConfirmationStatus("resolved")}
                  className="h-10 rounded-lg bg-slate-800 px-4 font-semibold text-white transition-colors duration-200 hover:bg-slate-900 disabled:opacity-50"
                >
                  {updating ? "Saving…" : "Resolve report"}
                </button>
              )}
            </div>
          )}
          {message && (
            <p role="status" className="text-sm text-[var(--color-muted)]">
              {message}
            </p>
          )}
        </>
      )}
      {photo && (
        <PhotoLightbox
          src={photo.src}
          alt={photo.alt}
          onClose={() => setPhoto(null)}
        />
      )}
      {confirmationStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="moderation-confirmation-heading"
            className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-white p-6 shadow-xl"
          >
            <p className="text-sm font-semibold text-teal-800">
              Confirm report update
            </p>
            <h2
              id="moderation-confirmation-heading"
              className="mt-2 text-xl font-semibold"
            >
              {confirmationStatus === "verified"
                ? "Verify this report?"
                : "Resolve this report?"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--color-muted)]">
              {confirmationStatus === "verified"
                ? "This report will be marked verified and become publicly identified as verified."
                : "This report will be marked resolved and its status will be visible to the community."}
            </p>
            {query.data?.title && (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium">
                {query.data.title}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmationStatus(null)}
                className="h-10 rounded-lg border border-[var(--color-border)] px-4 text-sm font-semibold transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmStatusChange}
                className="h-10 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
              >
                {confirmationStatus === "verified"
                  ? "Confirm verification"
                  : "Confirm resolution"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentView = searchParams.get("view");
  const selectedStatus = searchParams.get("status");
  const isAuditView = currentView === "audit";
  const isAllReportsView = currentView === "all";
  const status: StatusFilter = isStatusFilter(selectedStatus)
    ? selectedStatus
    : "all";
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null,
  );

  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/admin/dashboard/stats`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load dashboard statistics");
      return response.json() as Promise<DashboardStats>;
    },
  });

  const incidents = useQuery({
    queryKey: [
      "admin-incidents",
      isAllReportsView,
      status,
      search,
      dateFrom,
      dateTo,
      page,
    ],
    enabled: !isAuditView,
    queryFn: async () => {
      const params = new URLSearchParams({
        status: isAllReportsView ? status : "all",
        page: String(page),
        page_size: "20",
      });
      if (isAllReportsView && search) params.set("search", search);
      if (isAllReportsView && dateFrom) params.set("date_from", dateFrom);
      if (isAllReportsView && dateTo) params.set("date_to", dateTo);
      const response = await fetch(`${API_URL}/admin/incidents?${params}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load reports");
      return response.json() as Promise<AdminIncidentPage>;
    },
  });

  const audit = useQuery({
    queryKey: ["admin-audit", page],
    enabled: isAuditView,
    queryFn: async () => {
      const response = await fetch(
        `${API_URL}/admin/audit-logs?page=${page}&page_size=50`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unable to load moderation history");
      return response.json() as Promise<AuditLogPage>;
    },
  });

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchDraft.trim());
    setPage(1);
  }

  function navigateToView(view: string) {
    setPage(1);
    setSelectedIncidentId(null);
    if (view === "dashboard") setSearchParams({});
    else setSearchParams({ view });
  }

  function applyStatusFilter(value: string) {
    if (isStatusFilter(value)) setSearchParams({ view: "all", status: value });
    setPage(1);
  }

  const statCards = stats.data
    ? [
        ["Total reports", stats.data.total_reports],
        ["Community reports", stats.data.pending_incidents],
        ["Verified", stats.data.verified_incidents],
        ["Resolved", stats.data.resolved_incidents],
        ["Today", stats.data.reports_submitted_today],
      ]
    : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="flex flex-col rounded-xl border border-[var(--color-border)] bg-white p-3 lg:min-h-[calc(100vh-11rem)]">
        <div className="mb-4 flex items-center gap-2 px-2 py-2">
          <ShieldCheck aria-hidden="true" className="h-5 w-5 text-teal-700" />
          <span className="font-semibold">Moderation</span>
        </div>
        <nav aria-label="Admin navigation" className="space-y-1">
          {navigation.map(({ view, label, icon: Icon }) => {
            const active =
              view === "dashboard" ? !currentView : isAllReportsView;
            return (
              <button
                key={view}
                type="button"
                onClick={() => navigateToView(view)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? "bg-teal-50 text-teal-900"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => navigateToView("audit")}
            aria-current={isAuditView ? "page" : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
              isAuditView
                ? "bg-teal-50 text-teal-900"
                : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <History aria-hidden="true" className="h-4 w-4" />
            Audit logs
          </button>
        </nav>
        <div className="mt-auto border-t border-[var(--color-border)] pt-3">
          <AccountSettings />
          <SignOutButton className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50" />
        </div>
      </aside>

      <section className="min-w-0 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-teal-800">
              Community reports
            </p>
            <h1 className="text-3xl font-semibold">
              {isAuditView
                ? "Audit logs"
                : isAllReportsView
                  ? "All reports"
                  : "Dashboard"}
            </h1>
          </div>
          <Link
            to="/dashboard"
            className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            User dashboard
          </Link>
        </header>

        {!isAuditView && !isAllReportsView && (
          <section aria-label="Report statistics">
            {stats.isLoading ? (
              <p role="status" className="text-sm text-[var(--color-muted)]">
                Loading statistics…
              </p>
            ) : stats.isError ? (
              <p role="alert" className="text-sm text-red-700">
                Dashboard statistics could not be loaded.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {statCards.map(([label, value]) => (
                  <article
                    key={label}
                    className="rounded-xl border border-[var(--color-border)] bg-white p-4 transition-shadow duration-200 hover:shadow-md"
                  >
                    <p className="text-sm text-[var(--color-muted)]">{label}</p>
                    <p className="mt-1 text-2xl font-semibold">{value}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {isAuditView ? (
          audit.isLoading ? (
            <p role="status" className="text-sm text-[var(--color-muted)]">
              Loading audit logs…
            </p>
          ) : audit.isError || !audit.data ? (
            <p role="alert" className="text-sm text-red-700">
              Audit logs could not be loaded.
            </p>
          ) : audit.data.items.length === 0 ? (
            <p className="rounded-xl border border-[var(--color-border)] bg-white p-5 text-sm text-[var(--color-muted)]">
              No moderation actions yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-white">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-[var(--color-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-4 py-3 font-medium">Admin ID</th>
                    <th className="px-4 py-3 font-medium">Incident</th>
                    <th className="px-4 py-3 font-medium">Change</th>
                    <th className="px-4 py-3 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {audit.data.items.map((entry) => (
                    <tr
                      key={entry.id}
                      className="transition-colors duration-200 hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        {new Date(entry.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {entry.admin_user_id ?? "Deleted administrator"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {entry.incident_id}
                      </td>
                      <td className="px-4 py-3">
                        {formatStatus(entry.previous_status)} →{" "}
                        {formatStatus(entry.new_status)}
                      </td>
                      <td className="max-w-56 px-4 py-3">
                        {entry.note ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <>
            {isAllReportsView ? (
              <form
                onSubmit={applySearch}
                className="grid gap-3 rounded-xl border border-[var(--color-border)] bg-white p-4 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1fr)_minmax(9rem,auto)_auto_auto_auto]"
                aria-label="Filter reports"
              >
                <label className="sm:col-span-2 xl:col-span-1">
                  <span className="sr-only">Search reports</span>
                  <input
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                    placeholder="Search reports"
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] px-3 text-sm outline-none transition-colors duration-200 focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted)]">
                  Status
                  <select
                    value={status}
                    onChange={(event) => applyStatusFilter(event.target.value)}
                    className="mt-1 block h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-2 text-sm text-slate-800"
                  >
                    {(["all", "pending", "verified", "resolved"] as const).map(
                      (value) => (
                        <option key={value} value={value}>
                          {statusNames[value]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="text-xs text-[var(--color-muted)]">
                  From
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => {
                      setDateFrom(event.target.value);
                      setPage(1);
                    }}
                    className="mt-1 block h-10 w-full rounded-lg border border-[var(--color-border)] px-2 text-sm text-slate-800"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted)]">
                  To
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(event) => {
                      setDateTo(event.target.value);
                      setPage(1);
                    }}
                    className="mt-1 block h-10 w-full rounded-lg border border-[var(--color-border)] px-2 text-sm text-slate-800"
                  />
                </label>
                <button
                  type="submit"
                  className="h-10 self-end rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-800"
                >
                  Apply
                </button>
              </form>
            ) : (
              <h2 className="text-xl font-semibold">Reports</h2>
            )}

            {incidents.isLoading ? (
              <p role="status" className="text-sm text-[var(--color-muted)]">
                Loading reports…
              </p>
            ) : incidents.isError || !incidents.data ? (
              <p role="alert" className="text-sm text-red-700">
                Reports could not be loaded.
              </p>
            ) : incidents.data.items.length === 0 ? (
              <p className="rounded-xl border border-[var(--color-border)] bg-white p-5 text-sm text-[var(--color-muted)]">
                No reports found.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-white shadow-sm transition-shadow duration-200 hover:shadow-md">
                  <table className="w-full min-w-[850px] text-left text-sm">
                    <thead className="bg-slate-50 text-[var(--color-muted)]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Report</th>
                        <th className="px-4 py-3 font-medium">Location</th>
                        <th className="px-4 py-3 font-medium">Reporter</th>
                        <th className="px-4 py-3 font-medium">Submitted</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {incidents.data.items.map((incident) => (
                        <tr
                          key={incident.id}
                          className="align-top transition-colors duration-200 hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold">{incident.title}</p>
                            <p className="mt-1 text-xs capitalize text-[var(--color-muted)]">
                              {incident.category}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {englishMunicipalityName(
                              incident.district,
                              incident.municipality,
                            )}
                            , ward {incident.ward},{" "}
                            {englishDistrictName(incident.district)}
                          </td>
                          <td className="px-4 py-3">
                            <p>{formatStatus(incident.reporter_type)}</p>
                            <p
                              className="mt-1 max-w-40 truncate font-mono text-[10px] text-[var(--color-muted)]"
                              title={incident.reporter_reference}
                            >
                              {incident.reporter_reference}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {new Date(incident.created_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                incident.moderation_status === "pending"
                                  ? "bg-amber-100 text-amber-900"
                                  : incident.moderation_status === "verified"
                                    ? "bg-teal-100 text-teal-900"
                                    : "bg-slate-100 text-slate-800"
                              }`}
                            >
                              {moderationLabel(incident.moderation_status)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedIncidentId(incident.id)}
                              className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 font-semibold transition-colors duration-200 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {incidents.data.total_pages > 1 && (
                  <nav
                    aria-label="Report pages"
                    className="flex items-center justify-between"
                  >
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((value) => value - 1)}
                      className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm transition-colors duration-200 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="text-sm text-[var(--color-muted)]">
                      Page {incidents.data.page} of {incidents.data.total_pages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= incidents.data.total_pages}
                      onClick={() => setPage((value) => value + 1)}
                      className="rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm transition-colors duration-200 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )}
          </>
        )}

        {selectedIncidentId && !isAuditView && (
          <IncidentReview
            incidentId={selectedIncidentId}
            onClose={() => setSelectedIncidentId(null)}
          />
        )}
      </section>
    </div>
  );
}
