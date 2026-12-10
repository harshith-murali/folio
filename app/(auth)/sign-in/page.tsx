import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; verified?: string; error?: string }> }) {
  const sp = await searchParams;
  return <SignInForm next={sp.next} reset={sp.reset === "1"} error={sp.error} />;
}
