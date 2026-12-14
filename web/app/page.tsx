import Link from "next/link";
import { Search, Leaf, Glasses, ArrowUpRight } from "lucide-react";
import { Cards, Empty } from "@/components/cards";
import { FrameShapes } from "@/components/frame-shapes";
import { fromApi } from "@/lib/backend";
import { conditions, lenses, shapes, sorts, type Market } from "@/lib/types";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function Home({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const scalar = (key: string) => typeof raw[key] === "string" ? raw[key] as string : "";
  const range = (key: string, max: number) => {
    const value = Number(scalar(key));
    return Number.isInteger(value) && value >= 1 && value <= max ? String(value) : "";
  };
  const selected = (key: string, options: string[]) => options.includes(scalar(key)) ? scalar(key) : "";
  const filters = {
    q: scalar("q").trim().slice(0, 100), shape: selected("shape", shapes),
    condition: selected("condition", conditions), lens_type: selected("lens_type", lenses),
    max_price: range("max_price", 100000), sort: selected("sort", sorts.map(([value]) => value)) || "newest",
  };
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const page = Number(range("page", 1000)) || 1;
  params.set("page", String(page));
  const market = await fromApi<Market>("/listings?" + params).catch(() => null);
  const filtered = Object.entries(filters).some(([key, value]) => key !== "sort" && value);
  function nextPage(number: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(number));
    return "/?" + next + "#marketplace";
  }

  return <>
    <section className="hero shell">
      <div className="hero-copy">
        <span className="eyebrow hero-label"><Leaf size={15} /> THE PRE-OWNED EYEWEAR MARKETPLACE</span>
        <h1>Good frames<br />deserve another <em>look.</em></h1>
        <p>Find pre-owned glasses with character, or pass on a pair you no longer wear.</p>
        <div className="actions"><Link className="button" href="/#marketplace">Explore frames</Link><Link className="button outline" href="/sell">Sell a pair <ArrowUpRight size={16} /></Link></div>
      </div>
      <div className="hero-photo"><img src="/images/hero.webp" alt="Amber tortoiseshell glasses on a pale stone plinth" fetchPriority="high" /></div>
    </section>
    <section className="market shell" id="marketplace">
      <div className="section-heading"><div><span className="eyebrow"><Glasses size={17} /> SHOP PRE-OWNED</span>
        <h2>{filtered ? "Find your pair" : "Explore the marketplace"}</h2></div>
        <div className="actions">
          <Link href="/recommendations">Compare with my prescription</Link>
          <Link href="/requests">Request a frame</Link>
          {filtered && <Link href="/#marketplace">Clear filters</Link>}
        </div>
      </div>
      <form action="/#marketplace" className="market-filters">
        <label className="search"><Search size={18} /><span className="sr-only">Search frames</span>
          <input name="q" type="search" placeholder="Try tortoiseshell or round" maxLength={100} defaultValue={filters.q} /></label>
        <label><span className="sr-only">Shape</span><select name="shape" defaultValue={filters.shape}><option value="">All shapes</option>{shapes.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label><span className="sr-only">Condition</span><select name="condition" defaultValue={filters.condition}><option value="">Any condition</option>{conditions.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label><span className="sr-only">Lens type</span><select name="lens_type" defaultValue={filters.lens_type}><option value="">Any lens type</option>{lenses.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label><span className="sr-only">Maximum price in rupees</span><input type="number" name="max_price" min={1} max={100000} placeholder="Max ₹" defaultValue={filters.max_price} /></label>
        <label><span className="sr-only">Sort listings</span><select name="sort" defaultValue={filters.sort}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="button" type="submit">Search</button>
      </form>
      {!market ? <Empty title="Marketplace temporarily unavailable" text="Please try again in a moment." />
        : market.items.length ? <Cards items={market.items} />
        : <Empty title={filtered ? "No frames found" : "The marketplace is open"} text={filtered ? "Try a different search or remove a filter." : "Have a pair to pass on? Give it a second life."} href={filtered ? "/#marketplace" : "/sell"} action={filtered ? "Clear filters" : "List a pair"} />}
      <nav className="pagination" aria-label="Marketplace pages">
        {page > 1 && <Link className="button outline" href={nextPage(page - 1)}>Previous</Link>}
        {market?.has_more && <Link className="button outline" href={nextPage(page + 1)}>Next page</Link>}
      </nav>
    </section>
    {!filtered && page === 1 && <FrameShapes />}
  </>;
}
