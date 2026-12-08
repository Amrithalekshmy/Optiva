"use client";

import { dimensions, type Dimension, type Measurements, type RecordedMeasurements } from "@/lib/intelligence";

export function FrameFields({ values, onChange, estimates = {} }: {
  values: Measurements; onChange: (field: Dimension, value: number | null) => void; estimates?: RecordedMeasurements;
}) {
  return <div className="measure-grid">{dimensions.map(([name, label, min, max]) => {
    const estimate = estimates[name];
    const guidance = estimate && estimate.value === values[name] && estimate.source === "photo_estimate"
      ? "Photo estimate, roughly ±" + estimate.uncertainty_mm + " mm"
      : estimate && estimate.value === values[name] && estimate.source === "arm_marking" ? "Read from the frame arm" : null;
    return <label key={name}>{label} (mm)
      <input type="number" min={min} max={max} step="0.1" value={values[name] ?? ""}
        onChange={(event) => onChange(name, event.target.value === "" ? null : Number(event.target.value))} />
      {guidance && <small>{guidance}</small>}
    </label>;
  })}</div>;
}
