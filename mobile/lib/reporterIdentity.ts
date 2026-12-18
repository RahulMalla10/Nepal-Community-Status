import * as SecureStore from "expo-secure-store";
import { issueAnonymousReporterToken } from "@/lib/api";

const REPORTER_TOKEN_KEY = "anonymous-reporter-token";

export async function getAnonymousReporterToken() {
  const storedToken = await SecureStore.getItemAsync(REPORTER_TOKEN_KEY);
  if (storedToken) return storedToken;

  const result = await issueAnonymousReporterToken();
  if (!result.reporter_token) {
    throw new Error("The anonymous reporting session could not be created.");
  }
  await SecureStore.setItemAsync(REPORTER_TOKEN_KEY, result.reporter_token);
  return result.reporter_token;
}

export function clearAnonymousReporterToken() {
  return SecureStore.deleteItemAsync(REPORTER_TOKEN_KEY);
}
