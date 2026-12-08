import Link from "next/link";
import { Cards, Empty } from "@/components/cards";
import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import { matchLabels, type RecommendedListing } from "@/lib/intelligence";

export const metadata = { title: "Prescription recommendations" };

export default async function RecommendationsPage() {
  await requireAccount("/recommendations");
  const result = await fromApi<{ has_prescription: boolean; items: RecommendedListing[] }>("/recommendations", true);
  return <section className="shell page-space">
    <Link className="back-link" href="/#marketplace">Marketplace</Link>
    <h1>Frames for your prescription</h1>
    <p>Compare your confirmed values with recent listings. An optician must verify the existing lenses and fit before you reuse them.</p>
    {!result.has_prescription
      ? <Empty title="Add your prescription" text="Confirm your values privately to see comparisons." href="/account/prescription" action="Add prescription" />
      : <>
        <div className="match-guide">{Object.entries(matchLabels).map(([key, [title, description]]) => <div key={key}><strong>{title}</strong><p>{description}</p></div>)}</div>
        {result.items.length ? <Cards items={result.items} />
          : <Empty title="No recent listings to compare" text="Explore the marketplace as new frames are listed." href="/#marketplace" action="Explore frames" />}
        <Link className="text-link" href="/account/prescription">Manage my prescription</Link>
      </>}
  </section>;
}
