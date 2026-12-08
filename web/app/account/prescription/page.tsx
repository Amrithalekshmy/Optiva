import Link from "next/link";
import { PrescriptionForm } from "@/components/prescription-form";
import { requireAccount } from "@/lib/account";
import { fromApi } from "@/lib/backend";
import type { PrivatePrescription } from "@/lib/intelligence";

export const metadata = { title: "Private prescription" };

export default async function PrescriptionPage() {
  await requireAccount("/account/prescription");
  const initial = await fromApi<PrivatePrescription>("/account/prescription", true);
  return <section className="narrow sell-width page-space">
    <Link className="back-link" href="/account">Your account</Link>
    <h1>My prescription</h1>
    <p>Save your current glasses prescription to compare reported lens powers. Your values stay private and won’t appear on a listing.</p>
    <PrescriptionForm initial={initial} />
  </section>;
}
