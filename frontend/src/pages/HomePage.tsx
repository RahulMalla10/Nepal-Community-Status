import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Droplets,
  House,
  MapPinned,
  Radio,
  Road,
  Wrench,
  Zap,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  districts,
  englishDistrictName,
  englishMunicipalityName,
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
  lifecycle_status: string;
  verification_status: string;
  moderation_status: "pending" | "verified" | "resolved";
  updated_at: string;
};

type IncidentSummary = {
  active_count: number;
  resolved_count: number;
  recent_incidents: Incident[];
};

type IncidentPage = {
  items: Incident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

const categories = [
  { value: "", label: "All", icon: House },
  { value: "electricity", label: "Electricity", icon: Zap },
  { value: "water", label: "Water", icon: Droplets },
  { value: "road", label: "Road", icon: Road },
  { value: "landslide", label: "Landslide", icon: AlertCircle },
  { value: "internet", label: "Internet", icon: Radio },
  { value: "construction", label: "Construction", icon: Wrench },
] as const;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Unable to load community incident information");
  }
  return response.json() as Promise<T>;
}

function moderationLabel(status: Incident["moderation_status"]) {
  if (status === "pending") return "Community report";
  return status === "verified" ? "Verified" : "Resolved";
}

export default function HomePage() {
  const [district, setDistrict] = useState("");
  const [category, setCategory] = useState("");
  const [submittedDistrict, setSubmittedDistrict] = useState("");

  const summary = useQuery({
    queryKey: ["incident-summary"],
    queryFn: () => getJson<IncidentSummary>(`${API_URL}/incidents/summary`),
  });

  const incidents = useQuery({
    queryKey: ["incidents", submittedDistrict, category],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", page_size: "5" });
      if (submittedDistrict) params.set("district", submittedDistrict);
      if (category) params.set("category", category);
      return getJson<IncidentPage>(`${API_URL}/incidents?${params}`);
    },
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedDistrict(district.trim());
  }

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="home-heading"
        className="border-b border-[var(--color-border)] pb-7"
      >
        <p className="text-sm font-semibold text-teal-800">
          Community infrastructure updates
        </p>
        <h1
          id="home-heading"
          className="mt-2 text-3xl font-semibold text-[var(--color-ink)]"
        >
          Find disruptions near you
        </h1>
        <p className="mt-3 max-w-2xl text-[var(--color-muted)]">
          Search current community reports for essential services and local
          infrastructure across Nepal.
        </p>

        <form
          onSubmit={submitSearch}
          className="mt-5 flex max-w-2xl gap-2"
          role="search"
        >
          <label htmlFor="district" className="sr-only">
            District
          </label>
          <div className="relative min-w-0 flex-1">
            <MapPinned
              aria-hidden="true"
              className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"
            />
            <select
              id="district"
              name="district"
              value={district}
              onChange={(event) => setDistrict(event.target.value)}
              className="h-11 w-full rounded border border-[var(--color-border)] bg-white pl-10 pr-3 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
            >
              <option value="">All districts</option>
              {districts.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="h-11 rounded bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Search
          </button>
        </form>
      </section>

      <section aria-label="Incident categories">
        <h2 className="text-sm font-semibold text-[var(--color-ink)]">
          Category
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
              className={`flex h-10 items-center gap-2 rounded border px-3 text-sm ${
                category === value
                  ? "border-teal-700 bg-teal-50 font-semibold text-teal-800"
                  : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:bg-slate-50"
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {summary.isLoading ? (
        <p role="status" className="text-sm text-[var(--color-muted)]">
          Loading current database counts…
        </p>
      ) : summary.isError ? (
        <p role="alert" className="text-sm text-red-700">
          Current incident counts could not be loaded.
        </p>
      ) : (
        <section
          aria-label="Incident counts"
          className="grid max-w-md grid-cols-2 gap-3"
        >
          <div className="border-l-4 border-amber-500 bg-white px-4 py-3">
            <span className="block text-2xl font-semibold">
              {summary.data.active_count}
            </span>
            <span className="text-sm text-[var(--color-muted)]">Active</span>
          </div>
          <div className="border-l-4 border-emerald-600 bg-white px-4 py-3">
            <span className="block text-2xl font-semibold">
              {summary.data.resolved_count}
            </span>
            <span className="text-sm text-[var(--color-muted)]">Resolved</span>
          </div>
        </section>
      )}

      <section aria-labelledby="recent-heading">
        <div className="flex items-center justify-between">
          <h2 id="recent-heading" className="text-xl font-semibold">
            Recent incidents
          </h2>
          <Link
            to="/incidents"
            className="flex items-center gap-1 text-sm font-semibold text-teal-800"
          >
            View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        {incidents.isLoading ? (
          <p role="status" className="mt-4 text-sm text-[var(--color-muted)]">
            Loading incidents…
          </p>
        ) : incidents.isError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">
            Recent incidents could not be loaded.
          </p>
        ) : incidents.data.items.length === 0 ? (
          <p className="mt-4 border-l-4 border-slate-300 bg-white px-4 py-3 text-sm">
            No incidents match this search.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)] bg-white">
            {incidents.data.items.map((incident) => (
              <Link
                key={incident.id}
                to={`/incidents/${incident.id}`}
                className="block px-4 py-4 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">{incident.title}</h3>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">
                      {englishMunicipalityName(
                        incident.district,
                        incident.municipality,
                      )}
                      , ward {incident.ward},{" "}
                      {englishDistrictName(incident.district)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${
                      incident.moderation_status === "pending"
                        ? "bg-amber-100 text-amber-900"
                        : incident.moderation_status === "verified"
                          ? "bg-teal-100 text-teal-900"
                          : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {moderationLabel(incident.moderation_status)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section
        aria-labelledby="verification-heading"
        className="border-t border-[var(--color-border)] pt-6"
      >
        <h2 id="verification-heading" className="font-semibold">
          Verification levels
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="font-medium">Community reported</dt>
            <dd className="mt-1 text-sm text-[var(--color-muted)]">
              A user submitted this report.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Community confirmed</dt>
            <dd className="mt-1 text-sm text-[var(--color-muted)]">
              Other users independently confirmed it.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Officially verified</dt>
            <dd className="mt-1 text-sm text-[var(--color-muted)]">
              Verified only through an authoritative process.
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-sm text-[var(--color-muted)]">
          This is a community platform, not an official government or
          emergency-response service.
        </p>
      </section>
    </div>
  );
}
