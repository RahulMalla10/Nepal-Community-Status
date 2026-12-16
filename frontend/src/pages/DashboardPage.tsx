import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AccountSettings from "../components/AccountSettings";
import {
  englishDistrictName,
  englishMunicipalityName,
} from "../data/nepalAdministrativeAreas";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

type Incident = {
  id: string;
  title: string;
  lifecycle_status: string;
  verification_status: string;
  updated_at: string;
};

export default function DashboardPage() {
  const { user } = useAuth();
  const incidents = useQuery({
    queryKey: ["dashboard-incidents"],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/auth/me/incidents`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load your incidents");
      return response.json() as Promise<Incident[]>;
    },
  });

  const pending = useQuery({
    queryKey: ["dashboard-pending-incidents"],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/admin/incidents?page_size=100`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to load pending incidents");
      return response.json() as Promise<{
        items: Array<
          Incident & {
            district: string;
            municipality: string;
            ward: number;
          }
        >;
        total: number;
      }>;
    },
    enabled: user?.role === "admin",
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-800">Your account</p>
        <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div>
            <h1 className="text-3xl font-semibold">Dashboard</h1>
            <p className="mt-2 text-[var(--color-muted)]">
              Signed in as {user?.display_name}
            </p>
          </div>
          <AccountSettings />
        </div>
      </div>

      <section aria-labelledby="submitted-heading">
        <h2 id="submitted-heading" className="text-xl font-semibold">
          Submitted incidents
        </h2>
        {incidents.isLoading ? (
          <p role="status" className="mt-3 text-sm text-[var(--color-muted)]">
            Loading your incidents…
          </p>
        ) : incidents.isError ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Submitted incidents could not be loaded.
          </p>
        ) : incidents.data.length === 0 ? (
          <p className="mt-3 border-l-4 border-slate-300 bg-white px-4 py-3 text-sm">
            You have not submitted an incident while signed in.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)] bg-white">
            {incidents.data.map((incident) => (
              <Link
                key={incident.id}
                to={`/incidents/${incident.id}`}
                className="block px-4 py-4 hover:bg-slate-50"
              >
                <p className="font-semibold">{incident.title}</p>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  {incident.lifecycle_status} · {incident.verification_status}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {user?.role === "admin" && (
        <section aria-labelledby="pending-heading">
          <div className="flex items-center justify-between">
            <h2 id="pending-heading" className="text-xl font-semibold">
              Pending reports
            </h2>
            <Link to="/admin" className="text-sm font-semibold text-teal-800">
              Open admin dashboard
            </Link>
          </div>
          {pending.isLoading ? (
            <p role="status" className="mt-3 text-sm text-[var(--color-muted)]">
              Loading pending reports…
            </p>
          ) : pending.isError ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              Pending reports could not be loaded.
            </p>
          ) : pending.data.items.length === 0 ? (
            <p className="mt-3 border-l-4 border-slate-300 bg-white px-4 py-3 text-sm">
              No reports are pending review.
            </p>
          ) : (
            <>
              <p className="mt-3 text-sm text-[var(--color-muted)]">
                {pending.data.total} pending{" "}
                {pending.data.total === 1 ? "report" : "reports"}
              </p>
              <div className="mt-3 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)] bg-white">
                {pending.data.items.map((incident) => (
                  <Link
                    key={incident.id}
                    to={`/incidents/${incident.id}`}
                    className="block px-4 py-4 hover:bg-slate-50"
                  >
                    <p className="font-semibold">{incident.title}</p>
                    <p className="mt-1 text-sm text-[var(--color-muted)]">
                      {englishMunicipalityName(
                        incident.district,
                        incident.municipality,
                      )}
                      , ward {incident.ward},{" "}
                      {englishDistrictName(incident.district)}
                    </p>
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
