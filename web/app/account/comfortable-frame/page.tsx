import Link from "next/link";
import { ComfortableFrameForm } from "@/components/comfortable-frame-form";
import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import type { ComfortableFrame } from "@/lib/intelligence";

export const metadata = { title: "Comfortable frame measurements" };

export default async function ComfortableFramePage() {
  await requireAccount("/account/comfortable-frame");
  const { frame } = await fromApi<{ frame: ComfortableFrame | null }>("/account/comfortable-frame", true);
  return <section className="narrow sell-width page-space">
    <Link className="back-link" href="/account">Your account</Link><h1>My comfortable pair</h1>
    <p>Save the measurements from glasses that already feel right. Look for three numbers inside the arm or measure the frame with a ruler. These measurements stay private.</p>
    <ComfortableFrameForm initial={frame} />
  </section>;
}
