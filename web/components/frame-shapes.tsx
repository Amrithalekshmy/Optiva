import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const styles = [
  { name: "Round", image: "round", alt: "Honey tortoiseshell round frames" },
  { name: "Square", image: "square", alt: "Champagne square frames" },
  { name: "Cat-eye", image: "cat-eye", alt: "Olive cat-eye frames" },
];

export function FrameShapes() {
  return <section className="shell frame-shapes" aria-labelledby="frame-shapes-title">
    <h2 id="frame-shapes-title">Browse by frame shape</h2>
    <div className="shape-grid">{styles.map(({ name, image, alt }) =>
      <Link key={name} href={"/?shape=" + name + "#marketplace"}>
        <img src={"/images/" + image + ".webp"} alt={alt} loading="lazy" width={500} height={400} />
        <span>{name} <ArrowUpRight size={17} aria-hidden="true" /></span>
      </Link>)}</div>
  </section>;
}
