import type { Metadata } from "next";
import Link from "next/link";
import { Glasses, Heart, UserRound, Plus } from "lucide-react";
import "./styles.css";

export const metadata: Metadata = {
  title: { default: "Optiva — Good frames deserve another look", template: "%s — Optiva" },
  description: "Discover pre-owned eyewear and give good frames a second life.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="shell nav">
        <Link className="wordmark" href="/" aria-label="Optiva home"><Glasses size={27} strokeWidth={1.65} />optiva<span>.</span></Link>
        <nav aria-label="Main navigation">
          <Link className="browse-link" href="/#marketplace">Explore frames</Link>
          <Link className="icon-link" href="/saved" aria-label="Saved frames" title="Saved frames"><Heart size={19} /></Link>
          <Link className="icon-link" href="/account" aria-label="Your account" title="Your account"><UserRound size={19} /></Link>
          <Link className="button nav-sell" href="/sell"><Plus size={16} /> <span>Sell a pair</span></Link>
        </nav>
      </div>
    </header>
    <main id="main">{children}</main>
    <footer className="site-footer"><div className="shell footer-inner">
      <Link className="wordmark" href="/"><Glasses size={24} strokeWidth={1.65} />optiva<span>.</span></Link>
      <small>Made for a more circular wardrobe.</small>
      <small>© {new Date().getFullYear()} Optiva</small>
    </div></footer>
  </body></html>;
}
