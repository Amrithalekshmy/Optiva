"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi, errorText } from "@/lib/client";

export function TryOnConsent({ id, enabled }: { id: string; enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function update() {
    setBusy(true);
    setError("");
    try {
      await callApi("/listings/" + id + "/try-on", "PUT", { enabled: !enabled });
      router.refresh();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="form-stack">
    <p>Try-on sharing is {enabled ? "on" : "off"}. When it’s on, signed-in shoppers can use this listing’s transparent cutout.</p>
    <button type="button" className="button outline" disabled={busy} onClick={() => void update()}>
      {enabled ? "Turn off virtual try-on" : "Enable virtual try-on"}
    </button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
