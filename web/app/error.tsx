"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="narrow page-space"><h1>This page couldn’t load.</h1><p>Try again in a moment.</p>
    <button className="button" onClick={reset}>Try again</button></section>;
}
