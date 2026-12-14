import { notFound } from "next/navigation";
import { fromApi } from "@/lib/backend";
import { ApiError } from "@/lib/types";
import { dimensions, type FrameDetails, type Measurements } from "@/lib/intelligence";
import { FrameSpecifications } from "@/components/frame-specifications";
import { RequestCheck, type Optician } from "@/components/optician-forms";
import { PassportControls, type Sharing } from "@/components/passport-controls";

export type Check = {status:string; clinic:string; recorded_at:string | null; measurements:Measurements | null};
type Passport = {
  owner:boolean; frame:(FrameDetails & {title:string; brand:string; shape:string}) | null;
  sharing?:Sharing; history:{kind:string;description:string;created_at:string}[]; checks:Check[];
};
export const metadata = { title: "Eyewear passport" };

export default async function PassportPage({ params }: {params:Promise<{id:string}>}) {
  const {id} = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const passport = await fromApi<Passport>("/passports/" + id,true).catch((error) => {
    if (error instanceof ApiError && [404,422].includes(error.status)) notFound();
    throw error;
  });
  const opticians = passport.owner ? await fromApi<Optician[]>("/opticians",true) : [];
  return <section className="narrow sell-width page-space form-stack"><h1>{passport.frame?.title ?? "Eyewear passport"}</h1>
    {passport.frame && <><p>{passport.frame.brand} · {passport.frame.shape}</p><FrameSpecifications frame={passport.frame} /></>}
    {passport.history.length > 0 && <section className="panel"><h2>Frame history</h2>
      {passport.history.map((event,i) => <article className="thread" key={i}>
        <strong>{event.kind === "repair" ? "Repair" : "Transfer"}</strong>
        <p>{event.description}</p><small>{event.created_at.slice(0,10)}</small>
      </article>)}</section>}
    {passport.checks.length > 0 && <section className="panel"><h2>Optician measurement checks</h2>
      {passport.checks.map((check,i) => <article className="thread" key={i}>
        <strong>{check.clinic}</strong><p>{check.recorded_at ? "Recorded " + check.recorded_at.slice(0,10) : check.status}</p>
        {dimensions.map(([key,label]) => check.measurements?.[key] != null &&
          <p key={key}>{label}: {check.measurements[key]} mm</p>)}
      </article>)}
      <p className="lens-note">These records cover frame dimensions. Existing lenses and fit require a separate optical assessment.</p>
    </section>}
    <a className="text-link" href={"/api/passports/" + id} download={"optiva-passport-" + id + ".json"}>Download passport as JSON</a>
    {passport.owner && passport.sharing && <PassportControls id={id} sharing={passport.sharing} />}
    {passport.owner && <RequestCheck id={id} opticians={opticians} pending={passport.checks.some((check) => check.status === "pending")} />}
  </section>;
}
