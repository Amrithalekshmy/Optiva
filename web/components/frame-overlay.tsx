"use client";

import { useEffect, useState } from "react";
import type { FrameScan } from "@/lib/intelligence";

export function FrameOverlay({ file, scan }: { file: File; scan: FrameScan }) {
  const [localUrl, setLocalUrl] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!scan.overlay || !localUrl) return null;
  const { image_size: [width, height], outline, lenses } = scan.overlay;
  return <div className="two">
    <figure>
      <div className="frame-overlay" style={{ aspectRatio: width + "/" + height }}>
        <img src={localUrl} alt="Your front photo" />
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {[outline, ...lenses].map(([x, y, w, h], index) =>
            <rect key={index} x={x} y={y} width={w} height={h}
              fill="none" stroke={index === 0 ? "#ffffff" : "#e2ff9b"} strokeDasharray={index === 0 ? "8 4" : undefined}
              strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
        </svg>
      </div>
      <figcaption>Detected frame and lens boundaries</figcaption>
    </figure>
    {scan.has_asset && scan.scan_id && <figure><img className="transparent-preview"
      src={"/api/frames/drafts/" + scan.scan_id + "/asset"} alt="Transparent frame cutout" />
      <figcaption>Cutout preview</figcaption></figure>}
  </div>;
}
