"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { useState, type FormEvent } from "react";
import { callApi, errorText } from "@/lib/client";
import { ApiError, photoUrl, signIn, type Listing } from "@/lib/types";

export function Gallery({ item }: { item: Pick<Listing, "id" | "title" | "photo_count"> }) {
  const [position, setPosition] = useState(0);
  return <div className="gallery">
    <img className="gallery-main" src={photoUrl(item.id, position)} alt={item.title + " — photo " + (position + 1)} width={720} height={580} />
    {item.photo_count > 1 && <div className="thumbnails">{Array.from({ length: item.photo_count }, (_, index) =>
      <button type="button" key={index} aria-pressed={position === index} aria-label={"Show photo " + (index + 1)} onClick={() => setPosition(index)}>
        <img src={photoUrl(item.id, index)} alt="" width={68} height={56} />
      </button>)}</div>}
  </div>;
}

export function ListingActions({ id, initialSaved, isOwner, signedIn, active }: {
  id: string; initialSaved: boolean; isOwner: boolean; signedIn: boolean; active: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const login = signIn("/listing/" + id);

  async function act(work: () => Promise<unknown>, finish: () => void) {
    setBusy(true);
    setError("");
    try { await work(); finish(); }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) router.push(login);
      setError(errorText(failure));
    } finally { setBusy(false); }
  }

  function message(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget).get("body");
    void act(() => callApi("/listings/" + id + "/inquiries", "POST", { body }), () => setSent(true));
  }

  if (!active) return <p>This listing has been archived.</p>;
  return <div className="listing-actions">
    {isOwner ? <>
      <button className="button outline" onClick={() => setConfirm(!confirm)} disabled={busy}>{confirm ? "Keep listing" : "Archive listing"}</button>
      {confirm && <div className="form-stack"><p>Archiving removes the listing from the marketplace and deletes its stored lens values.</p>
        <button className="button" disabled={busy} onClick={() => void act(() => callApi("/listings/" + id, "DELETE"), () => router.refresh())}>Confirm archive</button></div>}
    </> : !signedIn ? <Link href={login} className="button">Sign in to save or contact seller</Link>
      : <>
        <button className="button outline" type="button" aria-pressed={saved} disabled={busy} onClick={() => void act(() => callApi("/saved/" + id, saved ? "DELETE" : "PUT"), () => setSaved(!saved))}>
          <Heart size={18} fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save frame"}
        </button>
        {sent ? <p role="status">Inquiry sent. <Link href="/account#inquiries" className="text-link">View inquiries</Link></p>
          : <form className="form-stack" onSubmit={message}><label>Ask the seller<textarea name="body" rows={3} required minLength={3} maxLength={1000} placeholder="Ask about condition or availability." /></label>
            <button className="button" disabled={busy}>Send inquiry</button></form>}
      </>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}
