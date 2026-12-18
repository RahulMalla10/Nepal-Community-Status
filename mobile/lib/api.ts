export type Incident = {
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
  media_preview: {
    kind: string;
    url: string;
    content_type: string;
    original_name: string;
  } | null;
};

export type IncidentSummary = {
  active_count: number;
  resolved_count: number;
  recent_incidents: Incident[];
};

export type IncidentPage = {
  items: Incident[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

export type IncidentDetail = Incident & {
  updates: {
    id: string;
    previous_status: string;
    new_status: string;
    reason: string;
    created_at: string;
  }[];
  confirmation_count: number;
  media: {
    id: string;
    kind: string;
    url: string;
    content_type: string;
    original_name: string;
    size_bytes: number;
  }[];
};

export type User = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  email_verified: boolean;
};

export type AccessTokenResponse = {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
};

export type IncidentPayload = {
  title: string;
  description: string;
  category: string;
  district: string;
  municipality: string;
  ward: number;
  locality: string;
  latitude: number | null;
  longitude: number | null;
};

export type AdminIncident = Incident & {
  reporter_type: "anonymous" | "registered";
  reporter_reference: string;
};

export type AdminIncidentPage = Omit<IncidentPage, "items"> & {
  items: AdminIncident[];
};

export type AdminIncidentDetail = IncidentDetail &
  Pick<
    AdminIncident,
    "reporter_type" | "reporter_reference" | "moderation_status"
  > & {
    verified_by_id: string | null;
    verified_at: string | null;
    resolved_by_id: string | null;
    resolved_at: string | null;
  };

export type AdminDashboardStats = {
  total_reports: number;
  pending_incidents: number;
  verified_incidents: number;
  resolved_incidents: number;
  reports_submitted_today: number;
};

export type AdminAuditLog = {
  id: string;
  admin_user_id: string | null;
  incident_id: string;
  action: string;
  previous_status: string;
  new_status: string;
  note: string | null;
  created_at: string;
};

export type AdminAuditLogPage = {
  items: AdminAuditLog[];
  total: number;
  page: number;
  page_size: number;
};

const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch {
    throw new Error(
      "Couldn't connect to the service. Check your connection and API address, then try again.",
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}). Please try again.`;
    try {
      const body: unknown = await response.json();
      if (
        typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof body.detail === "string"
      ) {
        message = body.detail;
      } else if (
        typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof body.detail === "object" &&
        body.detail !== null &&
        "message" in body.detail &&
        typeof body.detail.message === "string"
      ) {
        message = body.detail.message;
        if (
          "next_allowed_at" in body.detail &&
          typeof body.detail.next_allowed_at === "string"
        ) {
          const nextAllowedAt = new Date(body.detail.next_allowed_at);
          if (!Number.isNaN(nextAllowedAt.getTime())) {
            message += ` You can report again after ${nextAllowedAt.toLocaleString()}.`;
          }
        }
      }
    } catch {
      // Keep the status-based message when the server does not return JSON.
    }
    throw new ApiError(message, response.status);
  }

  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

function authHeaders(accessToken?: string, reporterToken?: string) {
  return {
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(reporterToken
      ? { "X-Anonymous-Reporter-Token": reporterToken }
      : {}),
  };
}

function getJson<T>(path: string, accessToken?: string) {
  return requestJson<T>(path, {
    headers: authHeaders(accessToken),
  });
}

function postJson<T>(
  path: string,
  payload: object,
  accessToken?: string,
  reporterToken?: string,
) {
  return requestJson<T>(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(accessToken, reporterToken),
    },
    body: JSON.stringify(payload),
  });
}

function patchJson<T>(
  path: string,
  payload: object,
  accessToken: string,
) {
  return requestJson<T>(path, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(accessToken),
    },
    body: JSON.stringify(payload),
  });
}

export function getIncidentSummary() {
  return getJson<IncidentSummary>("/incidents/summary");
}

export type IncidentFilters = {
  district?: string;
  municipality?: string;
  ward?: number;
  locality?: string;
  category?: string;
  lifecycle_status?: string;
  page?: number;
  page_size?: number;
};

export function getIncidents(filters: IncidentFilters = {}) {
  const params = new URLSearchParams({
    page: String(filters.page ?? 1),
    page_size: String(filters.page_size ?? 30),
  });
  if (filters.district) params.set("district", filters.district);
  if (filters.municipality)
    params.set("municipality", filters.municipality);
  if (filters.ward) params.set("ward", String(filters.ward));
  if (filters.locality) params.set("locality", filters.locality);
  if (filters.category) params.set("category", filters.category);
  if (filters.lifecycle_status)
    params.set("lifecycle_status", filters.lifecycle_status);
  return getJson<IncidentPage>(`/incidents?${params.toString()}`);
}

export function getIncident(incidentId: string) {
  return getJson<IncidentDetail>(
    `/incidents/${encodeURIComponent(incidentId)}`,
  );
}

export function requestAccessToken(email: string, password: string) {
  return postJson<AccessTokenResponse>("/auth/token", { email, password });
}

export function registerAccount(
  email: string,
  password: string,
  displayName: string,
) {
  return postJson<User>("/auth/register", {
    email,
    password,
    display_name: displayName,
  });
}

export function verifyEmailForToken(email: string, code: string) {
  return postJson<AccessTokenResponse>("/auth/token/verify-email", {
    email,
    code,
  });
}

export function resendVerificationEmail(email: string, password: string) {
  return postJson<{ status: string }>("/auth/resend-verification", {
    email,
    password,
  });
}

export function issueAnonymousReporterToken() {
  return requestJson<{ reporter_token: string }>("/auth/anonymous-token", {
    method: "POST",
  });
}

export function createIncident(
  payload: IncidentPayload,
  accessToken?: string,
  reporterToken?: string,
) {
  return postJson<Incident>("/incidents", payload, accessToken, reporterToken);
}

export function getMyIncidents(accessToken: string) {
  return getJson<Incident[]>("/auth/me/incidents", accessToken);
}

export function deleteMyAccount(accessToken: string, password: string) {
  return requestJson<void>("/auth/me", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(accessToken),
    },
    body: JSON.stringify({ password }),
  });
}

export function confirmIncident(incidentId: string, accessToken: string) {
  return postJson<{ status: string }>(
    `/incidents/${encodeURIComponent(incidentId)}/confirm`,
    {},
    accessToken,
  );
}

export function getCurrentUser(accessToken: string) {
  return getJson<User>("/auth/me", accessToken);
}

export function getAdminDashboardStats(accessToken: string) {
  return getJson<AdminDashboardStats>(
    "/admin/dashboard/stats",
    accessToken,
  );
}

export function getAdminIncidents(
  accessToken: string,
  filters: {
    status?: "all" | "pending" | "verified" | "resolved";
    date_from?: string;
    date_to?: string;
    search?: string;
    page?: number;
    page_size?: number;
  } = {},
) {
  const params = new URLSearchParams({
    status: filters.status ?? "pending",
    page: String(filters.page ?? 1),
    page_size: String(filters.page_size ?? 20),
  });
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  if (filters.search) params.set("search", filters.search);
  return getJson<AdminIncidentPage>(
    `/admin/incidents?${params.toString()}`,
    accessToken,
  );
}

export function getAdminIncident(
  incidentId: string,
  accessToken: string,
) {
  return getJson<AdminIncidentDetail>(
    `/admin/incidents/${encodeURIComponent(incidentId)}`,
    accessToken,
  );
}

export function updateAdminIncidentStatus(
  incidentId: string,
  newStatus: "verified" | "resolved",
  note: string,
  accessToken: string,
) {
  return patchJson<AdminIncidentDetail>(
    `/admin/incidents/${encodeURIComponent(incidentId)}/status`,
    { new_status: newStatus, note: note || null },
    accessToken,
  );
}

export function getAdminAuditLogs(accessToken: string, page = 1) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: "50",
  });
  return getJson<AdminAuditLogPage>(
    `/admin/audit-logs?${params.toString()}`,
    accessToken,
  );
}

export function resolveMediaUrl(path: string) {
  const origin = API_URL.replace(/\/api\/v1\/?$/, "");
  return new URL(path, `${origin}/`).toString();
}

export function getApiUrl(path: string) {
  return `${API_URL}${path}`;
}

export function formatIncidentStatus(status: Incident["moderation_status"]) {
  if (status === "verified") return "Verified";
  if (status === "resolved") return "Resolved";
  return "Community report";
}

export function formatCategory(category: string) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}
