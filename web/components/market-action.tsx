"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { callApi, errorText } from "@/lib/client";

export function MarketAction({ path, method = "POST", title, body, children, destination }: {
  path: string; method?: string; title: string; body?: (fields: FormData) => unknown;
  children?: ReactNode; destination?: (result: { id: string }) => string;
}) {
  const router = useRouter();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [failed,setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const result = await callApi<{ id: string }>(path, method, body?.(new FormData(form)));
      if (destination) router.push(destination(result));
      router.refresh();
      setFailed(false);
      setMessage("Saved.");
    } catch (error) {
      setFailed(true);
      setMessage(errorText(error));
    } finally { setBusy(false); }
  }
  return <form className="form-stack" onSubmit={submit}>{children}
    <button className={children ? "button" : "button outline"} disabled={busy}>{busy ? "Saving…" : title}</button>
    {message && <small role={failed ? "alert" : "status"} className={failed ? "error" : ""}>{message}</small>}
  </form>;
}

export function numberField(fields: FormData, key: string) {
  const value = fields.get(key);
  return value ? Number(value) : null;
}
