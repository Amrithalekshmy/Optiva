import { backendUrl } from "@/lib/backend";

type Context = { params: Promise<{ path: string[] }> };

async function proxy(request: Request, context: Context) {
  const { path } = await context.params;
  if (path.some((segment) => !/^[a-zA-Z0-9-]+$/.test(segment))) {
    return Response.json({ detail: "Resource not found." }, { status: 404 });
  }
  const headers = new Headers();
  for (const name of ["cookie", "origin", "content-type", "content-length"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const limits: Record<string, number> = {
    listings: 21 * 1024 * 1024,
    "account/prescription/scan": 5 * 1024 * 1024,
    "frames/digitize": 11 * 1024 * 1024,
  };
  const maxBody = limits[path.join("/")] ?? 16 * 1024;
  if (hasBody && Number(headers.get("content-length")) > maxBody) {
    return Response.json({ detail: "Upload is too large." }, { status: 413 });
  }

  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method, headers, cache: "no-store", redirect: "manual",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
    };
    if (hasBody) {
      options.body = request.body;
      options.duplex = "half";
      if (!request.body) headers.set("content-length", "0");
    }
    const upstream = await fetch(backendUrl("/" + path.join("/") + new URL(request.url).search), options);
    const responseHeaders = new Headers({ "cache-control": "private, no-store" });
    for (const name of ["content-type", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ detail: "Optiva is temporarily unavailable. Try again shortly." }, { status: 503 });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
