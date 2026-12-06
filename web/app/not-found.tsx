import Link from "next/link";
export default function NotFound() {
  return <section className="narrow page-space"><h1>Page not found.</h1><Link href="/#marketplace" className="button">Explore frames</Link></section>;
}
