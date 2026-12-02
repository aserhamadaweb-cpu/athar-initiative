import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LoginForm } from "@/components/admin/LoginForm";
import { LeadersDesk } from "@/components/leaders/LeadersDesk";
import { isLocale } from "@/i18n/routing";
import { readAdminSession } from "@/lib/admin-session";
import { loadLeaderManageData } from "@/lib/leaders-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "leaders" });
  return {
    title: t("deskTitle"),
    robots: { index: false, follow: false },
  };
}

async function Screen() {
  const signedIn = await readAdminSession();
  if (!signedIn) return <LoginForm />;
  const data = await loadLeaderManageData();
  return (
    <LeadersDesk
      groups={data.groups}
      isAdmin
      backHref="/admin"
      logoutRedirect="/admin/leaders"
      error={data.error}
      needsSetup={data.needsSetup}
    />
  );
}

export default async function AdminLeadersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  return (
    <Suspense fallback={<p className="shell py-16 text-muted">{t("loading")}</p>}>
      <Screen />
    </Suspense>
  );
}
