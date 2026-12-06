"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Camera, Check } from "lucide-react";
import { callApi, errorText } from "@/lib/client";
import { ApiError, conditions, lenses, priceText, shapes, signIn } from "@/lib/types";

const steps = ["Frame details", "Photos and lenses", "Review"] as const;
const fileTypes = ["image/jpeg", "image/png", "image/webp"];
const eyeFields = [
  ["sphere", "Sphere (SPH)", -30, 30, 0.25], ["cylinder", "Cylinder (CYL)", -15, 15, 0.25],
  ["axis", "Axis", 1, 180, 1], ["add", "Addition (ADD)", 0.25, 5, 0.25],
] as const;

export function SellForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [lens, setLens] = useState(lenses[0]);
  const [addPrescription, setAddPrescription] = useState(false);
  const [review, setReview] = useState({ title: "", brand: "", price: 0, condition: "", share: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lensValuesAllowed = ["Single vision", "Progressive", "Bifocal"].includes(lens);
  const hasPrescription = lensValuesAllowed && addPrescription;

  function goTo(next: number) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => stepTitle.current?.focus());
  }

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!formRef.current) return;
    const data = new FormData(formRef.current);
    if (step === 0) { goTo(1); return; }
    if (!files.length || files.length > 4 || files.some((file) => !fileTypes.includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError("Choose one to four JPEG, PNG or WebP photos, up to 5 MB each.");
      return;
    }
    const number = (key: string) => data.get(key) ? Number(data.get(key)) : null;
    function eye(side: string) {
      return Object.fromEntries(eyeFields.map(([key]) => [key, number(side + "_" + key)]));
    }
    const prescription = hasPrescription ? { right: eye("right"), left: eye("left") } : null;
    if (prescription && Object.values(prescription).some((value) => Boolean(value.cylinder) !== (value.axis !== null))) {
      setError("Enter an axis only when cylinder power is nonzero.");
      return;
    }
    const fields = {
      title: String(data.get("title")), brand: String(data.get("brand")), price: Number(data.get("price")),
      condition: String(data.get("condition")), shape: String(data.get("shape")), description: String(data.get("description")),
      lens_type: lens, prescription, share_prescription: hasPrescription && data.has("share_prescription"),
    };
    if (step === 1) {
      setReview({ ...fields, share: fields.share_prescription });
      goTo(2);
      return;
    }
    const payload = new FormData();
    payload.set("payload", JSON.stringify(fields));
    files.forEach((file) => payload.append("photos", file));
    setBusy(true);
    try {
      const { id } = await callApi<{ id: string }>("/listings", "POST", payload);
      router.push("/listing/" + id);
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) router.push(signIn("/sell"));
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return <>
    <ol className="steps" aria-label="Listing progress">
      {steps.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}>
        <span>{index < step ? <Check size={15} /> : index + 1}</span>{label}</li>)}
    </ol>
    <form className="panel form-stack" ref={formRef} onSubmit={advance} noValidate={step === 2}>
      <h2 ref={stepTitle} tabIndex={-1}>{steps[step]}</h2>
      <div className="form-stack" hidden={step !== 0}>
        <label>Listing title<input name="title" placeholder="Amber round acetate frames" minLength={3} maxLength={80} required /></label>
        <div className="two"><label>Brand<input name="brand" placeholder="Unbranded if unknown" maxLength={50} required /></label>
          <label>Asking price (₹)<input name="price" type="number" min={1} max={100000} required /></label></div>
        <div className="two">
          <label>Condition<select name="condition">{conditions.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Frame shape<select name="shape">{shapes.map((value) => <option key={value}>{value}</option>)}</select></label>
        </div>
        <label>Description<textarea name="description" placeholder="Describe the fit, wear and any included accessories." rows={4} minLength={10} maxLength={1200} required /></label>
      </div>
      <div className="form-stack" hidden={step !== 1}>
        <label className="file-field"><Camera size={23} /> Frame photos
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
          <small>{files.length ? files.length + " selected" : "Add 1–4 photos, up to 5 MB each."} Show the front, sides and any wear. Keep prescription paperwork and personal details out of photos.</small>
        </label>
        <label>Lens type<select value={lens} onChange={(event) => setLens(event.target.value)}>{lenses.map((value) => <option key={value}>{value}</option>)}</select></label>
        {lensValuesAllowed && <label className="check"><input type="checkbox" checked={addPrescription} onChange={(event) => setAddPrescription(event.target.checked)} /> Add lens prescription values</label>}
        {hasPrescription && <>
          <p>Enter only the values for the lenses being sold. Ask an optician if you are unsure.</p>
          <div className="two">{["right", "left"].map((side) => <fieldset className="form-stack eye" key={side}>
            <legend>{side === "right" ? "Right eye (OD)" : "Left eye (OS)"}</legend>
            {eyeFields.map(([key, label, min, max, increment]) => <label key={key}>{label}<input name={side + "_" + key} type="number" min={min} max={max} step={increment} required={key === "sphere" && step === 1} /></label>)}
          </fieldset>)}</div>
          <label className="check"><input name="share_prescription" type="checkbox" /> Share these values with signed-in buyers</label>
        </>}
      </div>
      {step === 2 && <div className="review">
        <h3>{review.title}</h3><p>{review.brand} · {review.condition} · {priceText(review.price)}</p>
        <p>{files.length} {files.length === 1 ? "photo" : "photos"} · {lens}</p>
        {hasPrescription && <p>{review.share ? "Lens powers will be shown to signed-in members." : "Lens powers will be visible only to you."}</p>}
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        {step > 0 && <button type="button" className="button outline" onClick={() => goTo(step - 1)} disabled={busy}>Back</button>}
        <button className="button" formNoValidate={step === 2} disabled={busy}>{busy ? "Publishing…" : step === 2 ? "Publish listing" : "Continue"}</button>
      </div>
    </form>
  </>;
}
