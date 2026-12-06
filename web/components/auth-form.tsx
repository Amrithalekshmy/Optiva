"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { callApi, errorText } from "@/lib/client";

export function AuthForm({ register, destination }: { register: boolean; destination: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await callApi(register ? "/account/register" : "/account/login", "POST", fields);
      router.replace(destination);
      router.refresh();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="form-stack panel">
    {register && <label>Display name<input name="display_name" autoComplete="nickname" minLength={2} maxLength={60} required /></label>}
    <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Password<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128} required />
      {register && <small>Use at least 12 characters.</small>}
    </label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
  </form>;
}
