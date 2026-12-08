"use client";

import { eyeFields, type Eyes } from "@/lib/intelligence";

export function RxFields({ eyes, onChange, required = false, requireCylinder = false }: {
  eyes: Eyes; onChange: (value: Eyes) => void; required?: boolean; requireCylinder?: boolean;
}) {
  return <div className="two">{(["right", "left"] as const).map((side) => <fieldset className="form-stack eye" key={side}>
    <legend>{side === "right" ? "Right eye (OD)" : "Left eye (OS)"}</legend>
    {eyeFields.map(([key, label, min, max, increment]) => <label key={key}>{label}
      <input name={side + "_" + key} type="number" min={min} max={max} step={increment}
        required={required && (key === "sphere" || (requireCylinder && key === "cylinder"))}
        value={eyes[side][key] ?? ""}
        onChange={(event) => onChange({ ...eyes, [side]: { ...eyes[side], [key]: event.target.value === "" ? null : Number(event.target.value) } })} />
    </label>)}
  </fieldset>)}</div>;
}
