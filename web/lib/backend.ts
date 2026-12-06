import "server-only";
import { cookies } from "next/headers";
import { ApiError } from "./types";

export function backendUrl(path: string) {
  return new URL(path, process.env.API_BASE_URL || "http://127.0.0.1:8000");
}

export async function fromApi<T>(path: string, authenticated = false): Promise<T> {
  const headers = authenticated ? { cookie: (await cookies()).toString() } : undefined;
  const response = await fetch(backendUrl(path), {
    headers, cache: "no-store", signal: AbortSignal.timeout(8000),
  }).catch(() => { throw new ApiError(503, "Optiva is temporarily unavailable."); });
  if (!response.ok) throw new ApiError(response.status, "Unable to load this page.");
  return response.json();
}
