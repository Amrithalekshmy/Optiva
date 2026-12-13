"use client";

import { usePhotoUrl } from "@/lib/local-photo";
import { fullPhoto, type Crop } from "@/lib/frame-crop";

export function FrontCapture({ file, crop, disabled, onCrop }: {
  file: File; crop: Crop; disabled: boolean; onCrop: (crop: Crop) => void;
}) {
  const url = usePhotoUrl(file);
  const [left, top, right, bottom] = crop;
  return <details className="scan-box">
    <summary>Check framing or crop the photo</summary>
    <div className="scan-content form-stack">
      <p>Keep both rims level and leave a border around the whole frame. Trim away background objects or shadows before scanning.</p>
      {url && <div className="capture-guide">
        <img src={url} alt="Front frame photo with crop guide" />
        <div aria-hidden="true" style={{ left: left + "%", top: top + "%", right: right + "%", bottom: bottom + "%" }} />
      </div>}
      <div className="two">{["Left crop", "Top crop", "Right crop", "Bottom crop"].map((label, index) =>
        <label key={label}>{label}<input type="range" min={0} max={30} step={1} disabled={disabled} value={crop[index]}
          onChange={(event) => {
            const updated = [...crop] as [number, number, number, number];
            updated[index] = Number(event.target.value);
            onCrop(updated);
          }} /></label>)}</div>
      <button type="button" className="button outline" disabled={disabled} onClick={() => onCrop(fullPhoto)}>Reset crop</button>
    </div>
  </details>;
}
