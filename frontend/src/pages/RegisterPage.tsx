import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { AuthRequestError } from "../auth/AuthRequestError";
import AuthCard from "../components/AuthCard";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [continueVerification, setContinueVerification] = useState(false);
  const [signInInstead, setSignInInstead] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionInProgress = useRef(false);

  function passwordValidationError(value: string) {
    if (value.length < 12) return "Password must be at least 12 characters";
    if (!/[A-Z]/.test(value))
      return "Password must contain an uppercase letter";
    if (!/[a-z]/.test(value)) return "Password must contain a lowercase letter";
    if (!/[0-9]/.test(value)) return "Password must contain a number";
    const specialCharacters = "!@#$%^&*()-_=+[]{};:,.<>?/\\";
    if (
      ![...value].some((character) => specialCharacters.includes(character))
    ) {
      return "Password must contain a special character";
    }
    return "";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    setError("");
    setNotice("");
    setContinueVerification(false);
    setSignInInstead(false);
    const validationError = passwordValidationError(password);
    if (validationError) {
      setError(validationError);
      return;
    }
    submissionInProgress.current = true;
    setIsSubmitting(true);
    try {
      await register(email, password, displayName);
      navigate("/verify-email", { state: { email } });
    } catch (submitError) {
      if (
        submitError instanceof AuthRequestError &&
        submitError.status === 409
      ) {
        setNotice(submitError.message);
        setContinueVerification(
          submitError.message.startsWith("An unverified account"),
        );
        setSignInInstead(submitError.message.includes("Sign in instead"));
      } else {
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Registration could not be completed. Please try again.",
        );
      }
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create account"
      subtitle="Join your community in sharing and tracking local incidents."
    >
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="displayName"
            className="mb-1 block text-sm font-semibold"
          >
            Display name
          </label>
          <input
            id="displayName"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            minLength={2}
            maxLength={100}
            required
            className="h-11 w-full rounded border border-[var(--color-border)] bg-white px-3"
          />
        </div>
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
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={12}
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
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            12+ characters with uppercase, lowercase, number, and special
            character.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-teal-800">
            {notice}
          </p>
        )}
        {isSubmitting && (
          <p role="status" className="text-sm text-[var(--color-muted)]">
            Creating your account and sending the verification code…
          </p>
        )}
        {continueVerification && (
          <Link
            to="/verify-email"
            state={{ email }}
            className="block text-sm font-semibold text-teal-800"
          >
            Continue to email verification
          </Link>
        )}
        {signInInstead && (
          <Link
            to="/login"
            state={{ email }}
            className="block text-sm font-semibold text-teal-800"
          >
            Sign in to your existing account
          </Link>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 w-full rounded bg-teal-700 font-semibold text-white hover:bg-teal-800"
        >
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--color-muted)]">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-teal-800">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
