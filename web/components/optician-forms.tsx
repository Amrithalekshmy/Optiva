"use client";

import { dimensions } from "@/lib/intelligence";
import { MarketAction, numberField } from "./market-action";

export type Optician = {member_id:string; clinic:string};

export function RequestCheck({ id, opticians, pending }: {id:string; opticians:Optician[]; pending:boolean}) {
  return <section className="panel"><h2>Ask an optician to check this frame</h2>
    <p>The selected clinic can see this passport’s frame details while the request is open. Arrange an in-person inspection with the clinic.</p>
    {pending ? <MarketAction path={"/passports/" + id + "/checks"} method="DELETE" title="Cancel pending check" />
      : opticians.length ? <MarketAction path={"/passports/" + id + "/checks"} title="Request measurement check"
          body={(f) => ({optician_id:f.get("optician")})}>
          <label>Approved optician<select name="optician" required>
            <option value="">Choose a clinic</option>{opticians.map((item) => <option value={item.member_id} key={item.member_id}>{item.clinic}</option>)}
          </select></label>
        </MarketAction> : <p>No approved opticians are available yet.</p>}
  </section>;
}

export function RecordCheck({ id }: {id:string}) {
  return <div className="form-stack">
    <MarketAction path={"/optician-checks/" + id} method="PUT" title="Record measurements"
      body={(f) => ({action:"record",attested:f.has("attested"),measurements:Object.fromEntries(dimensions.map(([key]) => [key,numberField(f,key)]))})}>
      <div className="measure-grid">{dimensions.map(([key,label,min,max]) =>
        <label key={key}>{label} (mm)<input name={key} type="number" min={min} max={max} step="0.1" /></label>)}</div>
      <label className="check"><input type="checkbox" name="attested" required /> I inspected and measured this frame.</label>
    </MarketAction>
    <MarketAction path={"/optician-checks/" + id} method="PUT" title="Decline request" body={() => ({action:"decline"})} />
  </div>;
}
