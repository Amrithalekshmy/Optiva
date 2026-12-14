"use client";

import Link from "next/link";
import { shapes, priceText, type Listing } from "@/lib/types";
import { MarketAction, numberField } from "./market-action";

type Hit = { request_id: string; id: string; title: string; price: number };
export type RequestDashboard = {
  requests: { id: string; shape: string | null; max_price: number | null; min_width: number | null; max_width: number | null; offer_title: string | null; alerts: boolean }[];
  alerts: (Hit & { seen_at: string | null })[];
  matches: Hit[];
};

export function FrameRequests({ data, listings }: { data: RequestDashboard; listings: Listing[] }) {
  return <div className="form-stack">
    <section className="panel"><h2>Request a frame</h2><p>Save a style, budget or width range. An optional listing of your own enters the swap pool.</p>
      <MarketAction path="/frame-requests" title="Save frame request" body={(f) => ({
        shape: f.get("shape") || null, max_price: numberField(f,"price"), min_width: numberField(f,"min"),
        max_width: numberField(f,"max"), offer_id: f.get("offer") || null, alerts: f.has("alerts"),
      })}>
        <label>Shape<select name="shape"><option value="">Any shape</option>{shapes.map((shape) => <option key={shape}>{shape}</option>)}</select></label>
        <label>Maximum price (₹)<input name="price" type="number" min={1} max={100000} /></label>
        <div className="two">
          <label>Minimum frame width (mm)<input name="min" type="number" min={65} max={200} step="0.1" /></label>
          <label>Maximum frame width (mm)<input name="max" type="number" min={65} max={200} step="0.1" /></label>
        </div>
        <label>Offer one of my listings for a swap<select name="offer"><option value="">No swap offer</option>
          {listings.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label className="check"><input type="checkbox" name="alerts" /> Alert me here when a new listing matches</label>
      </MarketAction>
    </section>
    <section className="panel"><h2>My requests</h2>
      {!data.requests.length && <p>No active requests yet.</p>}
      {data.requests.map((item) => <article className="thread" key={item.id}>
        <h3>{item.shape ?? "Any shape"}{item.max_price ? " · up to " + priceText(item.max_price) : ""}</h3>
        {(item.min_width || item.max_width) && <p>Frame width {item.min_width ?? "any minimum"} to {item.max_width ?? "any maximum"} mm</p>}
        <p>{item.alerts ? "In-app alerts on" : "In-app alerts off"}</p>
        <MarketAction path={"/frame-requests/" + item.id + "/alerts"} method="PUT"
          title={item.alerts ? "Turn alerts off" : "Turn alerts on"} body={() => ({enabled:!item.alerts})} />
        {data.matches.filter((hit) => hit.request_id === item.id).map((hit) =>
          <p key={hit.id}><Link className="text-link" href={"/listing/" + hit.id}>{hit.title}</Link> · {priceText(hit.price)}</p>)}
        {item.offer_title && <><p>Offering {item.offer_title}</p>
          <MarketAction path="/swaps" title="Find and propose a swap" body={() => ({ request_id: item.id })} /></>}
        <MarketAction path={"/frame-requests/" + item.id} method="DELETE" title="Close request" />
      </article>)}
    </section>
    <section className="panel"><h2>Match alerts</h2>
      {!data.alerts.length && <p>New listings that match opted-in requests appear here.</p>}
      {data.alerts.map((hit) => <article className="thread" key={hit.request_id + hit.id}>
        <Link className="text-link" href={"/listing/" + hit.id}>{hit.title}</Link>
        {!hit.seen_at && <MarketAction path={"/frame-requests/" + hit.request_id + "/alerts/" + hit.id} method="PUT" title="Mark as read" />}
      </article>)}
    </section>
  </div>;
}
