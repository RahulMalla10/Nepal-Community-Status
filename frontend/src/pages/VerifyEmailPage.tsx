import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const initialEmail =
    typeof location.state?.email === "string" ? location.state.email : "";
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const response = await fetch(`${API_URL}/auth/verify-email`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
    if (!response.ok) {
      const body = (await response.json()) as { detail?: string };
      setError(body.detail ?? "Verification failed");
      return;
    }
    setMessage("Email verified.");
    navigate("/dashboard");
  }

  async function resend() {
    setError("");
    setMessage("");
    if (!password) {
      setError("Enter your password to resend the verification code.");
      return;
    }
    const response = await fetch(`${API_URL}/auth/resend-verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      setError("A new code could not be sent.");
      return;
    }
    setMessage("A new 24-hour verification code was sent.");
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">Verify email</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Enter the 6-digit code sent to your email. It expires after 24 hours.
      </p>
      <form onSubmit={verify} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-semibold">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
          />
        </div>
        <div>
          <label htmlFor="code" className="mb-1 block text-sm font-semibold">
            6-digit code
          </label>
          <input
            id="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
            className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm text-emerald-700">
            {message}
          </p>
        )}
        <button
          type="submit"
          className="h-11 w-full rounded bg-teal-700 font-semibold text-white"
        >
          Verify email
        </button>
      </form>
      <div className="mt-5 border-t border-[var(--color-border)] pt-4">
        <label htmlFor="resendPassword" className="mb-1 block text-sm">
          Password required to resend
        </label>
        <div className="relative">
          <input
            id="resendPassword"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3 pr-11"
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-2 text-slate-600"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="h-5 w-5" />
            ) : (
              <Eye aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        </div>
        <button
          type="button"
          onClick={() => void resend()}
          className="mt-3 text-sm font-semibold text-teal-800"
        >
          Resend verification code
        </button>
      </div>
    </div>
  );
}
