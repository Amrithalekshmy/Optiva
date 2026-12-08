import { dimensions, type FrameDetails } from "@/lib/intelligence";

export function FrameSpecifications({ frame, assetUrl }: { frame: FrameDetails; assetUrl?: string }) {
  return <section className="panel lens-panel">
    <h2>Frame measurements</h2>
    {frame.colour && <p>Colour: {frame.colour}</p>}
    <dl className="measure-grid">{dimensions.map(([field, label]) => {
      const item = frame.dimensions[field];
      if (!item) return null;
      return <div key={field}><dt>{label}</dt><dd><strong>{item.value} mm</strong>
        {item.source === "photo_estimate" && <small> · approx. ±{item.uncertainty_mm} mm</small>}
        {item.source === "arm_marking" && <small> · arm marking</small>}
      </dd></div>;
    })}</dl>
    <p className="lens-note">Seller-reviewed measurements. Photo estimates can vary with angle and lighting.</p>
    {assetUrl && <a className="text-link" href={assetUrl} download="optiva-frame.png">Download your transparent cutout</a>}
  </section>;
}
