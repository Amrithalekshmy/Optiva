import Link from "next/link";
import { fromApi } from "@/lib/backend";
import { requireAccount } from "@/lib/account";

export const metadata = { title: "My eyewear passports" };

export default async function Passports() {
  await requireAccount("/passports");
  const items = await fromApi<{id:string; frame:{title:string; brand:string}}[]>("/passports",true);
  return <section className="narrow sell-width page-space form-stack"><h1>My eyewear passports</h1>
    {!items.length && <p>Create a passport from one of your active listings to start a frame history.</p>}
    {items.map((item) => <article className="panel" key={item.id}><h2><Link className="text-link"
      href={"/passport/" + item.id}>{item.frame.title}</Link></h2><p>{item.frame.brand}</p></article>)}
    <Link className="text-link" href="/account">Back to my listings</Link>
  </section>;
}
