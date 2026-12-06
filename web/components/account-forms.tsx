"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { callApi, errorText } from "@/lib/client";
import type { Profile } from "@/lib/types";

function useFormAction(run: (data: FormData) => Promise<unknown>, after: () => void) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setBusy(true);
    try { await run(new FormData(event.currentTarget)); after(); }
    catch (error) { setStatus(errorText(error)); }
    finally { setBusy(false); }
  }
  return { submit, status, busy };
}

export function ProfileForm({ profile }: { profile: Pick<Profile, "display_name" | "city" | "bio"> }) {
  const [saved, setSaved] = useState(false);
  const action = useFormAction((data) => {
    setSaved(false);
    return callApi("/account", "PUT", Object.fromEntries(data));
  }, () => setSaved(true));
  return <form className="form-stack" onSubmit={action.submit}>
    <label>Display name<input name="display_name" defaultValue={profile.display_name} minLength={2} maxLength={60} required /></label>
    <label>City<input name="city" defaultValue={profile.city} maxLength={80} /></label>
    <label>Bio<textarea name="bio" defaultValue={profile.bio} maxLength={400} rows={3} /></label>
    <button className="button" disabled={action.busy}>Save profile</button>
    {saved && <p role="status">Profile saved.</p>}
    {action.status && <p role="alert" className="error">{action.status}</p>}
  </form>;
}

export function SignOut() {
  const router = useRouter();
  const action = useFormAction(() => callApi("/account/logout", "POST"), () => { router.replace("/"); router.refresh(); });
  return <form onSubmit={action.submit}><button className="button outline" disabled={action.busy}>Sign out</button>
    {action.status && <p role="alert" className="error">{action.status}</p>}</form>;
}

export function ReplyForm({ id }: { id: string }) {
  const router = useRouter();
  const action = useFormAction((data) => callApi("/account/inquiries/" + id + "/reply", "PUT", Object.fromEntries(data)), () => router.refresh());
  return <form onSubmit={action.submit} className="form-stack">
    <label>Your reply<textarea name="body" minLength={3} maxLength={1000} rows={2} required /></label>
    <button className="button outline" disabled={action.busy}>Send reply</button>
    {action.status && <p role="alert" className="error">{action.status}</p>}
  </form>;
}
