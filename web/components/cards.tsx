import Link from "next/link";
import { Glasses, MapPin } from "lucide-react";
import { matchLabels, type Compatibility } from "@/lib/intelligence";
import { Listing, photoUrl, priceText } from "@/lib/types";

export function Cards({ items }: { items: (Listing & { compatibility?: Compatibility })[] }) {
  return <div className="listing-grid">
    {items.map((item) => <article className="listing-card" key={item.id}>
      <Link href={"/listing/" + item.id}>
        <div className="listing-photo">
          {item.photo_count > 0
            ? <img src={photoUrl(item.id)} alt={item.title} loading="lazy" width={420} height={320} />
            : <Glasses size={40} aria-hidden="true" />}
          <span className="photo-label">{item.active ? item.condition : "Archived"}</span>
        </div>
        <div className="card-caption">
          <span className="eyebrow">{item.brand}</span>
          <div className="card-title"><h3>{item.title}</h3><strong>{priceText(item.price)}</strong></div>
          <p>{item.shape} · {item.lens_type}</p>
          {item.compatibility && <span className={"match-pill match-" + item.compatibility}>{matchLabels[item.compatibility][0]}</span>}
          {item.city && <span className="location"><MapPin size={13} />{item.city}</span>}
        </div>
      </Link>
    </article>)}
  </div>;
}

export function Empty({ title, text, href, action }: { title: string; text: string; href?: string; action?: string }) {
  return <div className="empty"><Glasses size={30} strokeWidth={1.4} aria-hidden="true" />
    <h3>{title}</h3><p>{text}</p>{href && <Link href={href} className="button outline">{action}</Link>}
  </div>;
}
