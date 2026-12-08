"use client";

import { useState } from "react";
import { ScanLine } from "lucide-react";
import { callApi, errorText } from "@/lib/client";
import type { Eyes, RxScan } from "@/lib/intelligence";

export function RxScanUpload({ onScan, disabled = false }: { onScan: (eyes: Eyes) => void; disabled?: boolean }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string[]>();
  const [error, setError] = useState("");

  async function scan() {
    if (!file) return;
    setResult(undefined);
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose one file up to 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const { eyes, warnings } = await callApi<RxScan>("/account/prescription/scan", "POST", file);
      onScan(eyes);
      setResult(warnings);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="form-stack scan-box">
    <label><span><ScanLine className="inline" size={17} /> Scan a prescription</span>
      <input aria-label="Prescription document" type="file" disabled={busy || disabled} accept=".pdf,image/jpeg,image/png,image/webp"
        onChange={(event) => { setFile(event.target.files?.[0]); setResult(undefined); setError(""); }} />
    </label>
    <small>Use a clear photo, screenshot or PDF up to 5 MB. Keep the original nearby to verify the results.</small>
    <button type="button" className="button outline" disabled={!file || busy || disabled} onClick={() => void scan()}>
      {busy ? "Reading prescription…" : "Read document"}</button>
    {error && <p role="alert" className="error">{error}</p>}
    {result && <div role="status" className="scan-feedback"><p>Review the suggested values below. Unreadable fields are left blank.</p>
      {result.length > 0 && <ul>{result.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
    </div>}
  </div>;
}
