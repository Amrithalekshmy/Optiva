import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string }> }) {
  const { next, mode } = await searchParams;
  const destination = typeof next === "string" && /^\/(?!\/|\\)[a-zA-Z0-9/_-]*$/.test(next) ? next : "/account";
  const register = mode === "register";
  return <section className="narrow page-space">
    <div className="eyebrow">YOUR OPTIVA ACCOUNT</div>
    <h1>{register ? "Make yourself at home." : "Welcome back."}</h1>
    <p>{register ? "Create an account to save your favourites and list a pair." : "Sign in to access saved frames and manage your listings."}</p>
    <AuthForm register={register} destination={destination} />
    <p>{register ? "Already have an account? " : "New to Optiva? "}
      <Link className="text-link" href={"/signin?next=" + encodeURIComponent(destination) + (register ? "" : "&mode=register")}>{register ? "Sign in" : "Create an account"}</Link></p>
  </section>;
}
