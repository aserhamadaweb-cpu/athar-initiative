"use client";

import { useActionState, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { leaderLogin } from "@/app/actions/leaders";
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminResult } from "@/lib/admin-types";

type GroupOption = {
  id: string;
  kind: string;
  name_ar: string;
  name_en: string;
  leader_ar: string;
  leader_en: string;
};

const initial: AdminResult = { status: "idle" };

export function LeaderLoginForm({ groups }: { groups: GroupOption[] }) {
  const t = useTranslations("leaders");
  const admin = useTranslations("admin");
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState(leaderLogin, initial);
  const handled = useRef(initial);

  useEffect(() => {
    if (state.status !== "ok" || handled.current === state) return;
    handled.current = state;
    router.refresh();
  }, [router, state]);

  const message =
    state.status === "error"
      ? state.code === "limited"
        ? admin("limited")
        : admin("bad")
      : null;

  const governorates = groups.filter((g) => g.kind === "governorate");
  const leadership = groups.filter((g) => g.kind === "leadership");

  return (
    <section className="shell grid min-h-[60vh] place-items-center py-16">
      <form action={action} className="panel grid w-full max-w-md gap-4 p-6 sm:p-8">
        <p className="kicker">ATHAR</p>
        <h1 className="display text-4xl">{t("loginTitle")}</h1>
        <p className="text-muted">{t("loginLead")}</p>

        <label className="field">
          {t("pickGroup")}
          <select name="group_id" defaultValue={governorates[0]?.id ?? "__admin__"}>
            {governorates.map((g) => {
              const name = locale === "en" ? g.name_en : g.name_ar;
              const leader = locale === "en" ? g.leader_en : g.leader_ar;
              return (
                <option key={g.id} value={g.id}>
                  {leader ? `${name} — ${t("leaderLabel")}: ${leader}` : name}
                </option>
              );
            })}
            {leadership.map((g) => (
              <option key={g.id} value={g.id}>
                {locale === "en" ? g.name_en : g.name_ar}
              </option>
            ))}
            <option value="__admin__">{t("adminOption")}</option>
          </select>
        </label>

        <label className="field">
          {admin("password")}
          <input name="password" type="password" autoComplete="current-password" required />
        </label>

        {message ? (
          <p role="alert" className="font-bold">
            {message}
          </p>
        ) : null}

        <button className="btn btn-primary" disabled={pending}>
          {pending ? admin("working") : admin("enter")}
        </button>

        <Link className="btn btn-line" href="/leaders">
          {t("backLeaders")}
        </Link>
      </form>
    </section>
  );
}
