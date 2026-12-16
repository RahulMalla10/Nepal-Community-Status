const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";
const MEDIA_BASE_URL = new URL(API_URL, window.location.origin).origin;

export function resolveMediaUrl(url: string) {
  return new URL(url, MEDIA_BASE_URL).toString();
}
