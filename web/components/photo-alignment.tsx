"use client";

import type { Alignment, Point } from "@/lib/try-on";

export function PhotoAlignment({ eyes, onChange }: { eyes: Alignment; onChange: (eyes: Alignment) => void }) {
  return <details>
    <summary>Fine-tune eye positions</summary>
    <div className="two">{eyes.map(([x, y], i) => <fieldset className="form-stack eye" key={i}>
      <legend>{i === 0 ? "Left side of photo" : "Right side of photo"}</legend>
      {[x, y].map((value, axis) => <label key={axis}>{axis ? "Vertical position" : "Horizontal position"}
        <input type="range" min={0} max={100} step={0.5} value={value * 100}
          onChange={(event) => {
            const coordinate = Number(event.target.value) / 100;
            const next: Point = axis ? [x, coordinate] : [coordinate, y];
            onChange(i === 0 ? [next, eyes[1]] : [eyes[0], next]);
          }} /></label>)}
    </fieldset>)}</div>
  </details>;
}
