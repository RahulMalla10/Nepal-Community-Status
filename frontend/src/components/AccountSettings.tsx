import { useState, type FormEvent } from "react";
import { Settings, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

function displayRole(role?: string) {
  if (role === "user" || role === "reporter") return "Normal user";
  if (role === "admin") return "Administrator (Admin)";
  return "Not available";
}

export default function AccountSettings() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    setDeleteError("");
    if (deleteConfirmation !== "DELETE") {
      setDeleteError("Type DELETE exactly to confirm account deletion.");
      return;
    }

    setIsDeleting(true);
    let response: Response;
    try {
      response = await fetch(`${API_URL}/auth/me`, {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
    } catch {
      setDeleteError(
        "Could not reach the server. Your account was not deleted.",
      );
      setIsDeleting(false);
      return;
    }

    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { detail?: unknown };
        if (typeof body.detail === "string") detail = body.detail;
      } catch {
        detail = "";
      }
      setDeleteError(
        detail ||
          (response.status === 401
            ? "The password is incorrect. Your account was not deleted."
            : "Account could not be deleted. Please try again."),
      );
      setIsDeleting(false);
      return;
    }

    try {
      await logout();
      navigate("/");
    } catch {
      setDeleteError(
        "Your account was deleted, but sign-out could not be confirmed. Refresh the page to clear your session.",
      );
    }
    setIsDeleting(false);
  }

  function closeDeleteConfirmation() {
    setDeleteConfirmOpen(false);
    setDeleteConfirmation("");
    setDeletePassword("");
    setDeleteError("");
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-expanded={settingsOpen}
        aria-controls={settingsOpen ? "account-settings-panel" : undefined}
        onClick={() => setSettingsOpen((open) => !open)}
        className="flex h-10 items-center gap-2 rounded border border-[var(--color-border)] bg-white px-3 text-sm font-semibold transition-colors hover:bg-slate-50"
      >
        <Settings aria-hidden="true" className="h-4 w-4" />
        Settings
      </button>

      {settingsOpen && (
        <section
          id="account-settings-panel"
          aria-labelledby="settings-heading"
          className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--color-border)] bg-white p-5 shadow-lg"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="settings-heading" className="text-lg font-semibold">
                Account settings
              </h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Review your account details or permanently remove this account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                closeDeleteConfirmation();
              }}
              className="rounded px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
          </div>

          <dl className="mt-4 grid gap-3 border-y border-[var(--color-border)] py-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Name
              </dt>
              <dd className="mt-1 break-words text-sm font-medium">
                {user?.display_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Email
              </dt>
              <dd className="mt-1 break-all text-sm font-medium">
                {user?.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Role
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {displayRole(user?.role)}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={deleteConfirmOpen}
            onClick={() => {
              setDeleteError("");
              setDeleteConfirmOpen(true);
            }}
            className="mt-4 flex h-10 items-center gap-2 rounded border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-800 hover:bg-red-100"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            Delete account…
          </button>
        </section>
      )}

      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-heading"
            aria-describedby="delete-confirm-description"
            className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-white p-6 shadow-xl"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
              Confirmation 2 of 2
            </p>
            <h2
              id="delete-confirm-heading"
              className="mt-2 text-xl font-semibold"
            >
              Permanently delete your account?
            </h2>
            <p
              id="delete-confirm-description"
              className="mt-2 text-sm leading-6 text-[var(--color-muted)]"
            >
              This cannot be undone. Confirm your choice by typing DELETE and
              entering your current password.
            </p>
            <form onSubmit={deleteAccount} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="deleteConfirmation"
                  className="mb-1 block text-sm font-semibold"
                >
                  Type DELETE to confirm
                </label>
                <input
                  id="deleteConfirmation"
                  autoComplete="off"
                  autoFocus
                  value={deleteConfirmation}
                  onChange={(event) =>
                    setDeleteConfirmation(event.target.value)
                  }
                  required
                  disabled={isDeleting}
                  className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
                />
              </div>
              <div>
                <label
                  htmlFor="deletePassword"
                  className="mb-1 block text-sm font-semibold"
                >
                  Current password
                </label>
                <input
                  id="deletePassword"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  required
                  disabled={isDeleting}
                  className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
                />
              </div>
              {deleteError && (
                <p role="alert" className="text-sm text-red-700">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={closeDeleteConfirmation}
                  disabled={isDeleting}
                  className="h-10 rounded border border-[var(--color-border)] bg-white px-4 text-sm font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isDeleting ||
                    deleteConfirmation !== "DELETE" ||
                    !deletePassword
                  }
                  className="h-10 rounded bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
                >
                  {isDeleting ? "Deleting account…" : "Permanently delete"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
