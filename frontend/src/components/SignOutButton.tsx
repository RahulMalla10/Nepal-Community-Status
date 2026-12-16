import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

type SignOutButtonProps = {
  className?: string;
};

const defaultClassName =
  "flex items-center gap-2 rounded px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100";

export default function SignOutButton({
  className = defaultClassName,
}: SignOutButtonProps) {
  const { logout } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!dialogOpen || signingOut) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDialogOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dialogOpen, signingOut]);

  async function confirmSignOut() {
    setSigningOut(true);
    setError("");
    try {
      await logout();
      setDialogOpen(false);
    } catch {
      setError("Sign out could not be completed. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={dialogOpen}
        onClick={() => {
          setError("");
          setDialogOpen(true);
        }}
        className={className}
      >
        <LogOut aria-hidden="true" className="h-4 w-4" />
        Sign out
      </button>
      {dialogOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="sign-out-heading"
            className="w-full max-w-sm rounded-lg border border-[var(--color-border)] bg-white p-6 shadow-xl"
          >
            <h2 id="sign-out-heading" className="text-xl font-semibold">
              Sign out?
            </h2>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              You will need to sign in again to access your account.
            </p>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                disabled={signingOut}
                onClick={() => setDialogOpen(false)}
                className="h-10 rounded border border-[var(--color-border)] px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void confirmSignOut()}
                className="h-10 rounded bg-slate-800 px-4 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
