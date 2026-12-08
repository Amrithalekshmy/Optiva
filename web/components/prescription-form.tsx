"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { callApi, errorText } from "@/lib/client";
import { emptyEyes, opticalTypes, type Eyes, type PrivatePrescription, type Prescription } from "@/lib/intelligence";
import { RxFields } from "./rx-fields";
import { RxScanUpload } from "./rx-scan-upload";

export function PrescriptionForm({ initial }: { initial: PrivatePrescription }) {
  const [eyes, setEyes] = useState<Eyes>(initial.prescription ?? emptyEyes);
  const [lens, setLens] = useState<Prescription["lens_type"] | "">(initial.prescription?.lens_type ?? "");
  const [prism, setPrism] = useState(initial.prescription ? String(initial.prescription.has_prism) : "");
  const [confirmed, setConfirmed] = useState(false);
  const [saved, setSaved] = useState(Boolean(initial.prescription));
  const [askRemove, setAskRemove] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function edit(value: Eyes) {
    setEyes(value);
    setConfirmed(false);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    if (!confirmed || !lens || prism === "") return;
    for (const eye of Object.values(eyes)) {
      if (Boolean(eye.cylinder) !== (eye.axis !== null)) {
        setError("Enter an axis only for an eye with nonzero cylinder power.");
        return;
      }
      if ((lens !== "Single vision") !== (eye.add !== null)) {
        setError("Enter addition for both eyes with progressive or bifocal lenses. Leave it blank for single vision.");
        return;
      }
    }
    setBusy(true);
    try {
      await callApi("/account/prescription", "PUT", { right: eyes.right, left: eyes.left, lens_type: lens, has_prism: prism === "true", confirmed });
      setSaved(true);
      setConfirmed(false);
      setStatus("Prescription confirmed and saved privately.");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await callApi("/account/prescription", "DELETE");
      edit(emptyEyes);
      setLens("");
      setPrism("");
      setSaved(false);
      setAskRemove(false);
      setStatus("Prescription deleted.");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel form-stack" onSubmit={save}>
    <RxScanUpload onScan={edit} disabled={busy} />
    <h2>Review your values</h2>
    <p>Enter values exactly as written, including plus or minus signs. Enter zero cylinder only if your prescription or optician confirms there is no cylinder correction.</p>
    <div className="two">
      <label>Lens type<select required value={lens} onChange={(event) => { setLens(event.target.value as typeof lens); setConfirmed(false); }}>
        <option value="">Choose lens type</option>{opticalTypes.map((type) => <option key={type}>{type}</option>)}
      </select></label>
      <label>Does either eye need prism?<select required value={prism} onChange={(event) => { setPrism(event.target.value); setConfirmed(false); }}>
        <option value="">Check the prescription</option><option value="false">No prism correction</option><option value="true">Yes, prism is prescribed</option>
      </select></label>
    </div>
    <RxFields eyes={eyes} onChange={edit} required requireCylinder />
    <label className="check"><input type="checkbox" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
      I checked these values against my current prescription.</label>
    <div className="actions"><button className="button" disabled={busy}>Confirm and save</button>
      {saved && <button type="button" className="button outline" disabled={busy} onClick={() => setAskRemove(!askRemove)}>Delete saved prescription</button>}
      {saved && <Link className="text-link" href="/recommendations">See recommendations</Link>}
    </div>
    {askRemove && <div className="actions"><p>Delete these private values from your account?</p>
      <button type="button" className="button outline" disabled={busy} onClick={() => void remove()}>Confirm deletion</button></div>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </form>;
}
