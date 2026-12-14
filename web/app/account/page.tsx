import Link from "next/link";
import { Cards, Empty } from "@/components/cards";
import { ProfileForm, ReplyForm, SignOut } from "@/components/account-forms";
import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import type { Listing, Inquiry } from "@/lib/types";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  const profile = await requireAccount("/account");
  const [listings, inquiries] = await Promise.all([fromApi<Listing[]>("/account/listings", true), fromApi<Inquiry[]>("/account/inquiries", true)]);
  return <section className="shell page-space">
    <div className="section-heading"><h1>Your account</h1><SignOut /></div>
    <nav className="actions" aria-label="Private eyewear profile">
      <Link className="button outline" href="/requests">Requests and swaps</Link>
      <Link className="button outline" href="/passports">My passports</Link>
      <Link className="button outline" href="/optician">Optician requests</Link>
      <Link className="button outline" href="/account/prescription">My prescription</Link>
      <Link className="button outline" href="/account/comfortable-frame">My comfortable pair</Link>
    </nav>
    <div className="account-grid">
      <div className="panel"><h2>Public profile</h2><p>Your display name, city and bio are visible to other members.</p><ProfileForm profile={{ display_name: profile.display_name, city: profile.city, bio: profile.bio }} /><Link className="text-link" href={"/member/" + profile.id}>View public profile</Link></div>
      <div className="panel" id="inquiries"><h2>Inquiries</h2>
        {!inquiries.length && <p>Messages about frames you sell or ask about appear here.</p>}
        {inquiries.map((item) => <article key={item.id} className="thread">
          <h3>{item.title}</h3><small>{item.received ? "From " + item.buyer_name : "To " + item.seller_name}</small>
          <p>{item.body}</p>
          {item.reply ? <p className="reply"><strong>Seller reply</strong><br />{item.reply}</p> : item.received ? <ReplyForm id={item.id} /> : <small>Waiting for a reply</small>}
        </article>)}
      </div>
    </div>
    <div className="section-heading"><h2>Your listings</h2><Link className="button outline" href="/sell">Sell a pair</Link></div>
    {listings.length ? <Cards items={listings} /> : <Empty title="No listings yet" text="Your published and archived listings appear here." />}
  </section>;
}
