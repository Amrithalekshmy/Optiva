import { fromApi } from "@/lib/backend";
import { requireAccount } from "@/lib/account";
import type { Listing } from "@/lib/types";
import { FrameRequests, type RequestDashboard } from "@/components/frame-requests";

import { SwapList, type Swap } from "@/components/swap-list";

export const metadata = { title: "Frame requests" };

export default async function Requests() {
  await requireAccount("/requests");
  const [data,listings,swaps] = await Promise.all([
    fromApi<RequestDashboard>("/frame-requests",true),
    fromApi<Listing[]>("/account/listings",true),
    fromApi<Swap[]>("/swaps",true),
  ]);
  return <section className="narrow sell-width page-space"><h1>Find your next frame</h1>
    <SwapList items={swaps} />
    <FrameRequests data={data} listings={listings} />
  </section>;
}
