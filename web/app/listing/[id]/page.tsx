import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Glasses, MapPin } from "lucide-react";
import { Gallery, ListingActions } from "@/components/listing-actions";
import { VirtualPreview } from "@/components/virtual-preview";
import { TryOnConsent } from "@/components/try-on-consent";
import type { CutoutGeometry } from "@/lib/try-on";
import { PassportCreate } from "@/components/passport-create";
import { FitComparison } from "@/components/fit-comparison";
import type { ComfortableFrame } from "@/lib/intelligence";
import { FrameSpecifications } from "@/components/frame-specifications";
import { matchLabels, type Compatibility, type FrameDetails } from "@/lib/intelligence";
import { fromApi } from "@/lib/backend";
import { ApiError, priceText, signIn, type Account, type Detail, type Eye } from "@/lib/types";

export const metadata = { title: "Frame details" };

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [listing, viewer] = await Promise.all([
    fromApi<Detail & {frame: FrameDetails | null; has_frame_asset: boolean; try_on_ready: boolean; try_on_geometry: CutoutGeometry | null; can_manage_try_on: boolean; passport_id: string | null }>("/listings/" + id, true).catch((error) => {
      if (error instanceof ApiError && [404, 422].includes(error.status)) notFound();
      throw error;
    }),
    fromApi<Account>("/account", true).catch((error) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  ]);

  const item = listing;
  const hasMeasurements = item.active && item.frame && Object.keys(item.frame.dimensions).length > 0;
  const fit = viewer && hasMeasurements
    ? await fromApi<{ frame: ComfortableFrame | null }>("/account/comfortable-frame", true)
        .catch((error) => { if (error instanceof ApiError && error.status === 401) return null; throw error; })
    : null;
  const comparison = viewer && !item.is_owner
    ? await fromApi<{ has_prescription: boolean; compatibility: Compatibility }>("/listings/" + id + "/compatibility", true)
        .catch((error) => { if (error instanceof ApiError && [401, 404, 503].includes(error.status)) return null; throw error; })
    : null;
  const badge = comparison && (comparison.has_prescription || comparison.compatibility === "new_lenses")
    ? matchLabels[comparison.compatibility]
    : null;
  return <section className="shell page-space">
    <Link className="back-link" href="/#marketplace"><ArrowLeft size={17} /> Marketplace</Link>
    <div className="detail-grid">
      <Gallery item={{ id, title: item.title, photo_count: item.photo_count }} />
      <div className="detail-copy">
        <span className="eyebrow">{item.brand}</span>
        <h1>{item.title}</h1><div className="listing-price">{priceText(item.price)}</div>
        <div className="tags"><span>{item.active ? item.condition : "Archived"}</span><span>{item.shape}</span><span>{item.lens_type}</span></div>
        <p className="preserve">{item.description}</p>
        <Link className="seller" href={"/member/" + item.seller_id}><Glasses size={21} />
          <span><small>Listed by</small><strong>{item.seller_name}</strong>{item.city && <span className="location"><MapPin size={14} /> {item.city}</span>}</span>
        </Link>
        <ListingActions id={id} initialSaved={item.saved} active={item.active} isOwner={item.is_owner} signedIn={Boolean(viewer)} />
      </div>
    </div>
    <section className="panel lens-panel"><h2>Lens information</h2>
      <p>{item.lens_type}</p>
      {badge && <div className="scan-feedback"><strong>{badge[0]}</strong><p>{badge[1]}</p></div>}
      {item.prescription ? <div className="table-scroll"><table><thead><tr><th>Eye</th><th>SPH</th><th>CYL</th><th>Axis</th><th>ADD</th></tr></thead><tbody>
        {([["Right (OD)", item.prescription.right], ["Left (OS)", item.prescription.left]] as [string, Eye][]).map(([label, eye]) =>
          <tr key={label}><th scope="row">{label}</th><td>{eye.sphere.toFixed(2)}</td><td>{eye.cylinder?.toFixed(2) ?? "—"}</td><td>{eye.axis ?? "—"}</td><td>{eye.add?.toFixed(2) ?? "—"}</td></tr>)}
      </tbody></table></div>
      : item.can_sign_in_to_view ? <Link className="text-link" href={signIn("/listing/" + id)}>Sign in to view the seller’s lens values</Link>
      : <p>Lens powers are unavailable.</p>}
      <p className="lens-note">Lens values are seller-reported. Have an optician verify your prescription, the lenses and the fit before reusing the existing lenses.</p>
    </section>
    {(item.try_on_ready || item.can_manage_try_on) && <section className="panel lens-panel">
      <h2>Virtual try-on</h2>
      {item.try_on_ready && <p>Get a sense of the style. Check frame measurements separately for fit.</p>}
      {item.try_on_geometry && <details className="scan-box"><summary>Try these frames on a photo</summary>
        <VirtualPreview id={id} geometry={item.try_on_geometry} /></details>}
      {item.try_on_ready && !viewer && <Link className="text-link" href={signIn("/listing/" + id)}>Sign in for virtual try-on</Link>}
      {item.can_manage_try_on && <TryOnConsent id={id} enabled={item.try_on_ready} />}
    </section>}
    {item.passport_id && <p><Link className="text-link" href={"/passport/" + item.passport_id}>View shared eyewear passport</Link></p>}
    {item.active && item.is_owner && <PassportCreate id={id} />}
    {hasMeasurements && item.frame && <FitComparison id={id} signedIn={Boolean(viewer)} reference={fit?.frame ?? null} listing={item.frame.dimensions} />}
    {item.frame && <FrameSpecifications frame={item.frame} assetUrl={item.has_frame_asset ? "/api/listings/" + id + "/frame-asset" : undefined} />}
  </section>;
}
