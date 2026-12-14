"use client";

import { MarketAction } from "./market-action";

export function PassportCreate({ id }: { id: string }) {
  return <section className="panel lens-panel"><h2>Eyewear passport</h2><p>Start a private record for this frame.</p>
    <MarketAction path={"/listings/" + id + "/passport"} title="Open or create passport"
      destination={(result) => "/passport/" + result.id} />
  </section>;
}
