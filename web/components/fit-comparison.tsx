import Link from "next/link";
import { compareFrames } from "@/lib/fit";
import type { ComfortableFrame, RecordedMeasurements } from "@/lib/intelligence";
import { signIn } from "@/lib/types";

export function FitComparison({ id, signedIn, reference, listing }: {
  id: string; signedIn: boolean; reference: ComfortableFrame | null; listing: RecordedMeasurements;
}) {
  const rows = reference ? compareFrames(reference, listing) : [];
  return <section className="panel lens-panel">
    <h2>Compare with my comfortable pair</h2>
    {!signedIn ? <Link className="text-link" href={signIn("/listing/" + id)}>Sign in to compare measurements</Link>
      : !reference ? <Link className="text-link" href="/account/comfortable-frame">Add a comfortable pair</Link>
      : rows.length === 0 ? <p>These frames have no recorded measurements in common.</p>
      : <div className="table-scroll"><table>
        <caption>Compared with {reference.label}</caption>
        <thead><tr><th scope="col">Measurement</th><th scope="col">My pair</th><th scope="col">This frame</th><th scope="col">Difference</th></tr></thead>
        <tbody>{rows.map(({ key, label, mine, offered, description }) =>
          <tr key={key}><th scope="row">{label}</th><td>{mine} mm</td>
            <td>{offered.value} mm{offered.uncertainty_mm != null && <small> ±{offered.uncertainty_mm} mm</small>}</td>
            <td>{description}</td></tr>)}</tbody>
      </table></div>}
    {rows.length > 0 && <p className="lens-note">Use these differences as a size reference. Frame shape and adjustments also affect comfort.</p>}
  </section>;
}
