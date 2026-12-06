import { Cards, Empty } from "@/components/cards";
import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import type { Listing } from "@/lib/types";

export const metadata = { title: "Saved frames" };

export default async function SavedPage() {
  await requireAccount("/saved");
  const items = await fromApi<Listing[]>("/saved", true);
  return <section className="shell page-space">
    <h1>Saved frames</h1>
    {items.length ? <Cards items={items} /> : <Empty title="Keep an eye on a pair" text="Save a frame from its listing to find it here later." href="/#marketplace" action="Explore frames" />}
  </section>;
}
