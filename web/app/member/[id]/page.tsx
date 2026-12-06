import Link from "next/link";
import { notFound } from "next/navigation";
import { Cards, Empty } from "@/components/cards";
import { fromApi } from "@/lib/backend";
import { ApiError, type Market, type Profile } from "@/lib/types";

export const metadata = { title: "Member profile" };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const { id } = await params;
  const number = Number((await searchParams).page);
  const page = Number.isInteger(number) && number >= 1 && number <= 1000 ? number : 1;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [member, market] = await Promise.all([
    fromApi<Profile>("/members/" + id), fromApi<Market>("/listings?seller=" + id + "&page=" + page),
  ]).catch((error) => { if (error instanceof ApiError && [404, 422].includes(error.status)) notFound(); throw error; });
  return <section className="shell page-space">
    <h1>{member.display_name}</h1>
    {member.city && <p>{member.city}</p>}
    {member.bio && <p className="preserve">{member.bio}</p>}
    <h2>Frames from {member.display_name}</h2>
    {market.items.length ? <Cards items={market.items} /> : <Empty title="No frames on this page" text="Check the marketplace for more frames." href="/#marketplace" action="Explore frames" />}
    <nav aria-label="Profile listing pages" className="pagination">
      {page > 1 && <Link className="button outline" href={"?page=" + (page - 1)}>Previous</Link>}
      {market.has_more && <Link className="button outline" href={"?page=" + (page + 1)}>Next page</Link>}
    </nav>
  </section>;
}
