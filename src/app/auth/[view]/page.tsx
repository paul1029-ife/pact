import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Logo } from "@/components/ui";
import { AuthForm } from "@/components/auth-form";
import { isNeonAuthConfigured } from "@/lib/auth/server";

const VIEWS = { "sign-in": "Sign in", "sign-up": "Create account" } as const;
type View = keyof typeof VIEWS;

export async function generateMetadata({ params }: { params: Promise<{ view: string }> }): Promise<Metadata> {
  const { view } = await params;
  return { title: VIEWS[view as View] ?? "Account" };
}

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ view: string }>;
  searchParams: Promise<{ redirectTo?: string }>;
}) {
  const { view } = await params;
  if (!(view in VIEWS)) notFound();
  const { redirectTo } = await searchParams;
  return (
    <main id="main-content" className="container standalone auth-page">
      <Logo />
      <AuthForm
        view={view as View}
        enabled={isNeonAuthConfigured()}
        redirectTo={redirectTo}
      />
    </main>
  );
}
