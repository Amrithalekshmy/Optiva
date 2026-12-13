"use client";

import { useState, type MouseEvent } from "react";
import { imageError, usePhotoUrl } from "@/lib/local-photo";
import { alignCutout, type Alignment, type CutoutGeometry, type Point } from "@/lib/try-on";
import { PhotoAlignment } from "./photo-alignment";

const defaults: Alignment = [[0.38, 0.46], [0.62, 0.46]];

export function VirtualPreview({ id, geometry }: { id: string; geometry: CutoutGeometry }) {
  const [file, setFile] = useState<File>();
  const [size, setSize] = useState<Point>();
  const [eyes, setEyes] = useState<Alignment>(defaults);
  const [marker, setMarker] = useState(0);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(true);
  const photo = usePhotoUrl(file);

  function select(next?: File) {
    const issue = next ? imageError(next) : "";
    setError(issue);
    setSize(undefined);
    setEyes(defaults);
    setMarker(0);
    setVisible(true);
    setFile(issue ? undefined : next);
  }

  function mark(event: MouseEvent<HTMLDivElement>) {
    if (!size) return;
    const box = event.currentTarget.getBoundingClientRect();
    const point: Point = [
      Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)),
      Math.max(0, Math.min(1, (event.clientY - box.top) / box.height)),
    ];
    setEyes(marker === 0 ? [point, eyes[1]] : [eyes[0], point]);
    setMarker(1 - marker);
  }

  const transform = size && alignCutout(geometry.eyes, [
    [eyes[0][0] * size[0], eyes[0][1] * size[1]],
    [eyes[1][0] * size[0], eyes[1][1] * size[1]],
  ]);
  return <div className="form-stack scan-content">
    <p>Pick a straight-on photo and mark the centre of each eye. Your photo stays in this browser.</p>
    <label>Try-on photo<input key={file ? "loaded" : "empty"} type="file" accept="image/jpeg,image/png,image/webp"
      onChange={(event) => select(event.target.files?.[0])} /></label>
    {error && <p className="error" role="alert">{error}</p>}
    {photo && <div className="preview-stage" onClick={mark}>
      <img src={photo} alt="Your private try-on photo"
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalWidth * naturalHeight > 20_000_000 || Math.min(naturalWidth, naturalHeight) < 100) {
            select();
            setError("Choose a photo at least 100 pixels on each side and under 20 megapixels.");
          } else setSize([naturalWidth, naturalHeight]);
        }}
        onError={() => { select(); setError("This photo could not be opened."); }} />
      {size && <svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true">
        {transform && visible && <image href={"/api/listings/" + id + "/try-on-asset"} width={geometry.width}
          height={geometry.height} transform={`matrix(${transform.join(" ")})`}
          onError={() => setError("This listing’s preview is unavailable. Reload to check availability.")} />}
        {eyes.map(([x, y], i) => <circle key={i} cx={x * size[0]} cy={y * size[1]}
          r={Math.min(...size) / 95} fill={i === marker ? "#e2ff9b" : "#fff"} stroke="#27392d"
          strokeWidth={2} vectorEffect="non-scaling-stroke" />)}
      </svg>}
    </div>}
    {size && <>
      <small role="status">{transform ? (marker === 0 ? "Next marker: left side of photo." : "Next marker: right side of photo.")
        : "Place the left marker to the left of the right marker."}</small>
      <PhotoAlignment eyes={eyes} onChange={setEyes} />
      <div className="actions"><button type="button" className="button outline" aria-pressed={visible}
        onClick={() => setVisible(!visible)}>{visible ? "Hide frame" : "Show frame"}</button>
        <button type="button" className="button outline" onClick={() => { setEyes(defaults); setMarker(0); }}>Reset markers</button>
        <button type="button" className="button outline" onClick={() => select()}>Remove photo</button></div>
    </>}
  </div>;
}
