"use client";

import { useState, type FormEvent } from "react";
import { callApi, errorText } from "@/lib/client";
import { dimensions, type ComfortableFrame } from "@/lib/intelligence";
import { FrameFields } from "./frame-fields";

const initialFrame = { label: "My comfortable pair" };

export function ComfortableFrameForm({ initial }: { initial: ComfortableFrame | null }) {
  const [frame, setFrame] = useState<ComfortableFrame>(initial ?? initialFrame);
  const [saved, setSaved] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function persist(remove = false) {
    setError("");
    setStatus("");
    if (!remove && !dimensions.some(([key]) => frame[key] != null)) {
      setError("Enter at least one frame measurement.");
      return;
    }
    setBusy(true);
    try {
      await callApi("/account/comfortable-frame", remove ? "DELETE" : "PUT", remove ? undefined : frame);
      if (remove) setFrame(initialFrame);
      setSaved(!remove);
      setStatus(remove ? "Measurements deleted." : "Measurements saved privately.");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void persist();
  }
  return <form className="panel form-stack" onSubmit={submit}>
    <label>Pair name<input value={frame.label} maxLength={60} required
      onChange={(event) => setFrame({ ...frame, label: event.target.value })} /></label>
    <FrameFields values={frame} onChange={(name, value) => setFrame({ ...frame, [name]: value })} />
    <div className="actions">
      <button className="button" disabled={busy}>Save measurements</button>
      {saved && <button type="button" className="button outline" disabled={busy} onClick={() => void persist(true)}>Delete measurements</button>}
    </div>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </form>;
}
