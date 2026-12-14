"use client";

import Link from "next/link";
import { MarketAction } from "./market-action";

type State = "pending" | "agreed" | "cancelled" | "completed" | "expired";
export type Swap = {
  id: string; state: State; expires_at: string; accepted: boolean; handed_off: boolean;
  gives: string; receives: string; gives_id: string; receives_id: string; recipient: string; recipient_id: string;
};
const labels: Record<State,string> = {
  pending: "Waiting for acceptance", agreed: "Ready for handoff", cancelled: "Cancelled",
  completed: "Handoff confirmed", expired: "Expired",
};

export function SwapList({ items }: { items: Swap[] }) {
  return <section className="panel"><h2>My swaps</h2>
    {!items.length && <p>Proposals will appear here when Optiva finds a two- or three-person exchange.</p>}
    {items.map((item) => <article className="thread" key={item.id}>
      <h3>{labels[item.state]}</h3>
      <p>Give {item.gives} to <Link className="text-link" href={"/member/" + item.recipient_id}>{item.recipient}</Link>.</p>
      <p>Receive {item.state === "completed" ? item.receives :
        <Link className="text-link" href={"/listing/" + item.receives_id}>{item.receives}</Link>}.</p>
      {["pending","agreed"].includes(item.state) && <p>Respond by {new Date(item.expires_at).toISOString().slice(0,16).replace("T"," ")} UTC.</p>}
      <div className="actions">
        {item.state === "pending" && (item.accepted ? <p>You accepted. Waiting for the others.</p> :
          <MarketAction path={"/swaps/" + item.id} method="PUT" title="Accept swap" body={() => ({action:"accept"})} />)}
        {item.state === "agreed" && (item.handed_off ? <p>You confirmed your handoff.</p> :
          <MarketAction path={"/swaps/" + item.id} method="PUT" title="Confirm completed handoff" body={() => ({action:"confirm_handoff"})} />)}
        {["agreed","pending"].includes(item.state) && <MarketAction path={"/swaps/" + item.id} method="PUT"
          title="Withdraw" body={() => ({action:"withdraw"})} />}
      </div>
      {item.state === "agreed" && <p className="lens-note">Use listing inquiries to arrange the exchange. Confirm once you have given and received the agreed frames.</p>}
    </article>)}
  </section>;
}
