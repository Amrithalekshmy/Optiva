"use client";

import { useState } from "react";
import { ScanLine } from "lucide-react";
import { callApi, errorText } from "@/lib/client";
import { dimensions, type Dimension, type FrameInput, type FrameScan, type Measurements } from "@/lib/intelligence";
import { cropFrame, fullPhoto, type Crop } from "@/lib/frame-crop";
import { FrontCapture } from "./front-capture";
import { FrameFields } from "./frame-fields";
import { FrameOverlay } from "./frame-overlay";

export function FrameDigitizer({ onChange, onShape }: { onChange: (frame: FrameInput | null) => void; onShape: (shape: string) => void }) {
  const [front, setFront] = useState<File>();
  const [crop, setCrop] = useState<Crop>(fullPhoto);
  const [scannedFront, setScannedFront] = useState<File>();
  const [arm, setArm] = useState<File>();
  const [reference, setReference] = useState("");
  const [scan, setScan] = useState<FrameScan>();
  const [values, setValues] = useState<Measurements>({});
  const [colour, setColour] = useState("");
  const [include, setInclude] = useState(false);
  const [keepAsset, setKeepAsset] = useState(true);
  const [shareTryOn, setShareTryOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function publishDraft(draft: Measurements, color: string, accepted: boolean, attach: boolean, share = shareTryOn) {
    onChange(accepted ? { ...draft, colour: color.trim() || null, scan_id: scan?.scan_id ?? null, keep_asset: attach, share_try_on: attach && Boolean(scan?.has_asset) && share } : null);
  }
  function update(field: Dimension, value: number | null) {
    const next = { ...values, [field]: value };
    if (field === "lens_width" && value !== values.lens_width) {
      for (const key of ["frame_width", "lens_height"] as const) {
        if (scan?.measurements[key]?.source === "photo_estimate" && next[key] === scan.measurements[key]?.value) next[key] = null;
      }
    }
    setValues(next);
    publishDraft(next, colour, include, keepAsset);
  }
  function clearSuggested(current: Measurements): Measurements {
    const next = { ...current };
    for (const [key] of dimensions) {
      if (scan?.measurements[key]?.value === next[key]) delete next[key];
    }
    return next;
  }
  function invalidate() {
    setValues(clearSuggested);
    setScan(undefined);
    setShareTryOn(false);
    setInclude(false);
    setError("");
    onChange(null);
  }
  async function digitize() {
    if (!front) return;
    setError("");
    if ([front, arm].some((file) => file && file.size > 5 * 1024 * 1024)) {
      setError("Each frame photo must be 5 MB or smaller.");
      return;
    }
    if (reference && !(Number(reference) >= 20 && Number(reference) <= 85)) {
      setError("Enter a ruler-measured lens width between 20 and 85 mm.");
      return;
    }
    const form = new FormData();
    if (arm) form.set("arm", arm);
    if (reference) form.set("reference_lens_mm", reference);
    setBusy(true);
    try {
      const prepared = await cropFrame(front, crop);
      form.set("front", prepared);
      const result = await callApi<FrameScan>("/frames/digitize", "POST", form);
      setScan(result);
      setScannedFront(prepared);
      const next = clearSuggested(values);
      for (const [key] of dimensions) {
        if (result.measurements[key]) next[key] = result.measurements[key].value;
      }
      setValues(next);
      setColour(result.colour ?? colour);
      setInclude(false);
      setKeepAsset(true);
      setShareTryOn(false);
      onChange(null);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <details className="scan-box"><summary><ScanLine className="inline" size={17} /> Measure this frame (optional)</summary>
    <div className="form-stack scan-content">
      <p>Take a straight-on photo on a plain, contrasting background with space around the rims. Fold the arms back and avoid reflections.</p>
      <div className="two">
        <label>Front photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={(event) => { setFront(event.target.files?.[0]); setCrop(fullPhoto); invalidate(); }} /></label>
        <label>Frame-arm markings photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={(event) => { setArm(event.target.files?.[0]); invalidate(); }} /></label>
      </div>
      {front && <FrontCapture file={front} crop={crop} disabled={busy} onCrop={(value) => { setCrop(value); invalidate(); }} />}
      <label>Ruler-measured lens width (optional)
        <input inputMode="decimal" value={reference} disabled={busy} onChange={(event) => { setReference(event.target.value); invalidate(); }} />
        <small>For an unmarked frame, measure straight across one lens at its widest point and enter the width in mm.</small>
      </label>
      <button type="button" className="button outline" disabled={!front || busy} onClick={() => void digitize()}>
        {busy ? "Analyzing frame…" : "Analyze photos"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      {scan && <div className="form-stack" role="status">
        {scannedFront && <FrameOverlay file={scannedFront} scan={scan} />}
        {scan.warnings.length > 0 && <ul className="scan-feedback">{scan.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        {scan.shape && scan.shape !== "Other" && <button type="button" className="button outline" onClick={() => onShape(scan.shape!)}>
          Use suggested shape: {scan.shape}</button>}
      </div>}
      <p>Check the values below against the markings or a ruler. You can enter them by hand without uploading photos.</p>
      <FrameFields values={values} onChange={update} estimates={scan?.measurements} />
      <label>Frame colour<input maxLength={32} value={colour}
        onChange={(event) => { setColour(event.target.value); publishDraft(values, event.target.value, include, keepAsset); }} /></label>
      {scan?.has_asset && <label className="check"><input type="checkbox" checked={keepAsset} onChange={(event) => {
        setKeepAsset(event.target.checked); setShareTryOn(false);
        publishDraft(values, colour, include, event.target.checked, false);
      }} /> Keep the cutout in my listing record</label>}
      {scan?.has_asset && keepAsset && <label className="check"><input type="checkbox" checked={shareTryOn} onChange={(event) => {
        setShareTryOn(event.target.checked);
        publishDraft(values, colour, include, keepAsset, event.target.checked);
      }} /> Let signed-in shoppers use this cutout for virtual try-on</label>}
      <label className="check"><input type="checkbox" checked={include} disabled={busy} onChange={(event) => {
        setInclude(event.target.checked); publishDraft(values, colour, event.target.checked, keepAsset);
      }} /> I reviewed these measurements and want to include them</label>
    </div>
  </details>;
}
