import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Glasses, MapPin } from "lucide-react";
import { Gallery, ListingActions } from "@/components/listing-actions";
import { fromApi } from "@/lib/backend";
import { ApiError, priceText, signIn, type Account, type Detail, type Eye } from "@/lib/types";

export const metadata = { title: "Frame details" };

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [item, viewer] = await Promise.all([
    fromApi<Detail>("/listings/" + id, true).catch((error) => {
      if (error instanceof ApiError && [404, 422].includes(error.status)) notFound();
      throw error;
    }),
    fromApi<Account>("/account", true).catch((error) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  ]);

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
      {item.prescription ? <div className="table-scroll"><table><thead><tr><th>Eye</th><th>SPH</th><th>CYL</th><th>Axis</th><th>ADD</th></tr></thead><tbody>
        {([["Right (OD)", item.prescription.right], ["Left (OS)", item.prescription.left]] as [string, Eye][]).map(([label, eye]) =>
          <tr key={label}><th scope="row">{label}</th><td>{eye.sphere.toFixed(2)}</td><td>{eye.cylinder?.toFixed(2) ?? "—"}</td><td>{eye.axis ?? "—"}</td><td>{eye.add?.toFixed(2) ?? "—"}</td></tr>)}
      </tbody></table></div>
      : item.can_sign_in_to_view ? <Link className="text-link" href={signIn("/listing/" + id)}>Sign in to view the seller’s lens values</Link>
      : <p>Lens powers are unavailable.</p>}
      <p className="lens-note">Lens values are seller-reported. Ask an optician to check the frame and lenses for your prescription and fit before wearing them.</p>
    </section>
  </section>;
}
