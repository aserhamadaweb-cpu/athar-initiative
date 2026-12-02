import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LeaderLoginForm } from "@/components/leaders/LeaderLoginForm";
import { LeadersDesk } from "@/components/leaders/LeadersDesk";
import { isLocale } from "@/i18n/routing";
import { readAdminSession, readLeaderSession } from "@/lib/admin-session";
import { loadLeaderGroupOptions, loadLeaderManageData } from "@/lib/leaders-data";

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
  const [isAdmin, leader] = await Promise.all([readAdminSession(), readLeaderSession()]);
  if (isAdmin) {
    const data = await loadLeaderManageData();
    return (
      <LeadersDesk
        groups={data.groups}
        isAdmin
        backHref="/leaders"
        logoutRedirect="/leaders/manage"
        error={data.error}
        needsSetup={data.needsSetup}
      />
    );
  }

  if (leader) {
    const data = await loadLeaderManageData(leader.groupId);
    if (!data.error && data.groups.length > 0) {
      return (
        <LeadersDesk
          groups={data.groups}
          isAdmin={false}
          backHref="/leaders"
          logoutRedirect="/leaders/manage"
          error={data.error}
          needsSetup={data.needsSetup}
        />
      );
    }
  }

  const options = await loadLeaderGroupOptions();
  return <LeaderLoginForm groups={options} />;
}

export default async function LeadersManagePage({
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
