import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { leaveMembers } from "@/app/actions/members";
import { LeadersBoard } from "@/components/leaders/LeadersBoard";
import { JoinForm } from "@/components/teams/JoinForm";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { readAdminSession, readLeaderSession, readMemberSession } from "@/lib/admin-session";
import { getLeadersBoard } from "@/lib/supabase";

async function LeadersContent() {
  const t = await getTranslations("leaders");
  const org = await getTranslations("org");
  const [isMember, isAdmin, leader] = await Promise.all([
    readMemberSession(),
    readAdminSession(),
    readLeaderSession(),
  ]);

  if (!isMember && !isAdmin && !leader) {
    return (
      <div className="grid gap-6">
        <JoinForm />
        <div className="panel mx-auto flex w-full max-w-md flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm font-bold text-muted">{t("manageHint")}</p>
          <Link className="btn btn-line" href="/leaders/manage">
            {t("manageCta")}
          </Link>
        </div>
      </div>
    );
  }

  const { groups, fallback } = await getLeadersBoard();

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="btn btn-primary" href="/leaders/manage">
          {t("manageCta")}
        </Link>
        {isMember ? (
          <form action={leaveMembers}>
            <input type="hidden" name="redirectTo" value="/leaders" />
            <button className="btn btn-line">{org("leave")}</button>
          </form>
        ) : null}
      </div>
      <LeadersBoard groups={groups} fallback={fallback} />
    </div>
  );
}

export default async function LeadersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("leaders");
  const org = await getTranslations("org");

  return (
    <>
      <header className="shell pb-4 pt-14">
        <div className="panel stage-card wash-sky p-5 sm:p-8 md:p-10">
          <p className="kicker">{t("kicker")}</p>
          <h1 className="display mt-3 text-5xl md:text-6xl">
            {t("title")} <em>{t("titleEm")}</em>
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">{t("lead")}</p>
        </div>
      </header>
      <section className="shell py-8">
        <Suspense fallback={<p className="text-muted">{org("loading")}</p>}>
          <LeadersContent />
        </Suspense>
      </section>
    </>
  );
}
