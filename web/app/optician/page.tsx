import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import { RecordCheck } from "@/components/optician-forms";
import { FrameSpecifications } from "@/components/frame-specifications";
import type { FrameDetails } from "@/lib/intelligence";

export const metadata = { title: "Optician requests" };

export default async function Optician() {
  await requireAccount("/optician");
  const data = await fromApi<{eligible:boolean; checks:{id:string; frame:FrameDetails & {title:string;brand:string}}[]}>("/optician-checks",true);
  return <section className="narrow sell-width page-space form-stack"><h1>Optician requests</h1>
    {!data.eligible && <p>This inbox is available to approved optician accounts.</p>}
    {data.eligible && data.checks.length === 0 && <p>There are no open measurement checks.</p>}
    {data.checks.map((item) => <article className="panel form-stack" key={item.id}>
      <h2>{item.frame.title}</h2><p>{item.frame.brand}</p>
      <FrameSpecifications frame={item.frame} />
      <RecordCheck id={item.id} />
    </article>)}
  </section>;
}
