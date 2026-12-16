import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Eye, EyeOff } from "lucide-react";
import AuthCard from "../components/AuthCard";

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const initialEmail =
    typeof location.state?.email === "string" ? location.state.email : "";
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Login failed";
      setError(message);
      if (message === "Email verification required") {
        navigate("/verify-email", { state: { email } });
      }
    }
  }

  return (
    <AuthCard
      title="Sign in"
      subtitle="Sign in to manage your community reports."
    >
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-semibold">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
          />
        </div>
        <div>
          <label
            htmlFor="password"
            className="mb-1 block text-sm font-semibold"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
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
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="h-11 w-full rounded bg-teal-700 font-semibold text-white hover:bg-teal-800"
        >
          Sign in
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--color-muted)]">
        No account?{" "}
        <Link to="/register" className="font-semibold text-teal-800">
          Register
        </Link>
      </p>
    </AuthCard>
  );
}
