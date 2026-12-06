import { ApiError } from "./types";

export async function callApi<T = void>(path: string, method: string, data?: unknown): Promise<T> {
  const form = data instanceof FormData;
  const response = await fetch("/api" + path, {
    method, headers: form || data === undefined ? undefined : { "Content-Type": "application/json" },
    body: form ? data : data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => { throw new ApiError(503, "Connection lost. Please try again."); });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, typeof payload?.detail === "string" ? payload.detail : "Something went wrong. Try again.");
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
