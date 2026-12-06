import { SellForm } from "@/components/sell-form";
import { requireAccount } from "@/lib/account";

export const metadata = { title: "Sell a pair" };

export default async function SellPage() {
  await requireAccount("/sell");
  return <section className="narrow sell-width page-space">
    <span className="eyebrow">SELL ON OPTIVA</span><h1>Pass on a good pair.</h1>
    <p>Show buyers what makes your frames worth a second look.</p>
    <SellForm />
  </section>;
}
