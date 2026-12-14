"use client";

import { MarketAction } from "./market-action";

export type Sharing = {share_frame:boolean; share_history:boolean; share_checks:boolean};
const settings = [["share_frame","Frame details and dimensions"],
  ["share_history","Repair and ownership history"],["share_checks","Recorded optician measurements"]] as const;

export function PassportControls({ id, sharing }: { id:string; sharing:Sharing }) {
  return <div className="form-stack">
    <section className="panel"><h2>Sharing</h2><p>Anyone with the link can view the sections you select. Keep personal details out of repair entries.</p>
      <MarketAction path={"/passports/" + id} method="PUT" title="Save sharing" body={(f) =>
        Object.fromEntries(settings.map(([name]) => [name,f.has(name)]))}>
        {settings.map(([name,label]) => <label className="check" key={name}>
          <input name={name} type="checkbox" defaultChecked={sharing[name]} /> {label}</label>)}
      </MarketAction>
    </section>
    <section className="panel"><h2>Record a repair</h2>
      <MarketAction path={"/passports/" + id + "/repairs"} title="Add repair" body={(f) => ({description:f.get("description")})}>
        <label>What changed?<textarea name="description" required minLength={2} maxLength={300} /></label>
      </MarketAction>
    </section>
  </div>;
}
