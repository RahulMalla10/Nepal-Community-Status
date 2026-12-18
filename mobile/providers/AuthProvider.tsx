import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import {
  ApiError,
  getCurrentUser,
  registerAccount,
  requestAccessToken,
  resendVerificationEmail,
  verifyEmailForToken,
  type User,
} from "@/lib/api";

const ACCESS_TOKEN_KEY = "access-token";

type AuthContextValue = {
  ready: boolean;
  supported: boolean;
  user: User | null;
  accessToken: string | null;
  sessionError: string;
  signIn: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string, password: string) => Promise<string>;
  signOut: () => Promise<void>;
  retrySession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Your session couldn't be restored. Please try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supported = Platform.OS !== "web";
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState("");

  async function restoreSession(token: string | null) {
    setSessionError("");
    if (!token) {
      setAccessToken(null);
      setUser(null);
      return;
    }

    setAccessToken(token);
    try {
      setUser(await getCurrentUser(token));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
        setAccessToken(null);
        setUser(null);
        setSessionError("Your session expired. Please sign in again.");
        return;
      }
      setSessionError(errorMessage(error));
    }
  }

  useEffect(() => {
    let active = true;
    async function loadStoredSession() {
      try {
        if (supported) {
          const storedToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
          if (active) await restoreSession(storedToken);
        }
      } catch (error) {
        if (active) setSessionError(errorMessage(error));
      } finally {
        if (active) setReady(true);
      }
    }

    void loadStoredSession();
    return () => {
      active = false;
    };
  }, [supported]);

  async function saveSession(token: string, nextUser: User) {
    if (!supported) {
      throw new Error("Sign-in is available in the iOS or Android app.");
    }
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
    setAccessToken(token);
    setUser(nextUser);
    setSessionError("");
  }

  async function signIn(email: string, password: string) {
    const session = await requestAccessToken(email, password);
    await saveSession(session.access_token, session.user);
  }

  async function register(
    email: string,
    password: string,
    displayName: string,
  ) {
    await registerAccount(email, password, displayName);
  }

  async function verifyEmail(email: string, code: string) {
    const session = await verifyEmailForToken(email, code);
    await saveSession(session.access_token, session.user);
  }

  async function resendVerification(email: string, password: string) {
    const result = await resendVerificationEmail(email, password);
    return result.status;
  }

  async function signOut() {
    try {
      if (supported) await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    } finally {
      setAccessToken(null);
      setUser(null);
      setSessionError("");
    }
  }

  async function retrySession() {
    if (!supported) return;
    const storedToken =
      accessToken ?? (await SecureStore.getItemAsync(ACCESS_TOKEN_KEY));
    await restoreSession(storedToken);
  }

  return (
    <AuthContext.Provider
      value={{
        ready,
        supported,
        user,
        accessToken,
        sessionError,
        signIn,
        register,
        verifyEmail,
        resendVerification,
        signOut,
        retrySession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
