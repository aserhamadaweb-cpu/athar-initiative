"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { completeLeaderTask } from "@/app/actions/leaders";
import { LateMark } from "@/components/teams/LateMark";
import { NoticeIcon } from "@/components/teams/NoticeIcon";
import { useRouter } from "@/i18n/navigation";
import type { LeaderGroup } from "@/lib/leaders";
import { localToday, taskIsLate, type OrgStatus } from "@/lib/org";

function day(locale: string, value: string) {
  const [year, month, date] = value.split("-").map(Number);
  if (!year || !month || !date) return value;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en", { dateStyle: "medium" }).format(
    new Date(year, month - 1, date),
  );
}

function filterGroups(groups: LeaderGroup[], selectedId: string, needle: string) {
  return groups
    .filter((group) => selectedId === "all" || group.id === selectedId)
    .map((group) => {
      if (!needle) return group;
      const groupText = `${group.name_ar} ${group.name_en} ${group.leader_ar} ${group.leader_en} ${group.supervisor_ar} ${group.supervisor_en}`.toLowerCase();
      if (groupText.includes(needle)) return group;
      const members = group.members
        .map((member) => {
          const person = `${member.name_ar} ${member.name_en} ${member.role_ar} ${member.role_en} ${member.notice}`.toLowerCase();
          if (person.includes(needle)) return member;
          const tasks = member.tasks.filter((task) => task.title.toLowerCase().includes(needle));
          return tasks.length > 0 ? { ...member, tasks } : null;
        })
        .filter((member) => member !== null);
      return { ...group, members };
    })
    .filter((group) => (needle ? group.members.length > 0 : true));
}

const subscribeNoop = () => () => {};

function useClientToday() {
  return useSyncExternalStore(subscribeNoop, localToday, () => "");
}

export function LeadersBoard({
  groups,
  fallback,
}: {
  groups: LeaderGroup[];
  fallback?: boolean;
}) {
  const t = useTranslations("leaders");
  const org = useTranslations("org");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [leaderFilter, setLeaderFilter] = useState("all");
  const [govFilter, setGovFilter] = useState("all");
  const today = useClientToday();
  const needle = query.trim().toLowerCase();

  const leadershipGroups = useMemo(
    () => groups.filter((group) => group.kind === "leadership"),
    [groups],
  );
  const governorateGroups = useMemo(
    () => groups.filter((group) => group.kind === "governorate"),
    [groups],
  );

  const visibleLeadership = useMemo(
    () => filterGroups(leadershipGroups, leaderFilter, needle),
    [leadershipGroups, leaderFilter, needle],
  );
  const visibleGovernorates = useMemo(
    () => filterGroups(governorateGroups, govFilter, needle),
    [governorateGroups, govFilter, needle],
  );

  return (
    <div className="grid gap-10">
      {fallback ? (
        <p className="panel p-4 text-sm font-bold text-muted">{t("setupPending")}</p>
      ) : null}

      <div className="grid gap-2">
        <label className="field">
          {t("search")}
          <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
        </label>
        <p className="text-sm font-bold text-muted">{org("checkHint")}</p>
      </div>

      {/* Part 1: Leaders & Teachers */}
      <GroupSection
        title={t("partLeaders")}
        lead={t("partLeadersLead")}
        allLabel={t("allGroups")}
        allItems={leadershipGroups}
        visibleItems={visibleLeadership}
        selectedId={leaderFilter}
        onSelect={setLeaderFilter}
        today={today}
        locale={locale}
        fallback={fallback}
      />

      {/* Part 2: Governorate Teams */}
      <GroupSection
        title={t("partGovernorates")}
        lead={t("partGovernoratesLead")}
        allLabel={t("allGovs")}
        allItems={governorateGroups}
        visibleItems={visibleGovernorates}
        selectedId={govFilter}
        onSelect={setGovFilter}
        today={today}
        locale={locale}
        fallback={fallback}
      />
    </div>
  );
}

function GroupSection({
  title,
  lead,
  allLabel,
  allItems,
  visibleItems,
  selectedId,
  onSelect,
  today,
  locale,
  fallback,
}: {
  title: string;
  lead: string;
  allLabel: string;
  allItems: LeaderGroup[];
  visibleItems: LeaderGroup[];
  selectedId: string;
  onSelect: (id: string) => void;
  today: string;
  locale: string;
  fallback?: boolean;
}) {
  const t = useTranslations("leaders");
  const org = useTranslations("org");

  return (
    <section className="grid gap-5">
      <div>
        <h2 className="display ruled text-3xl md:text-4xl">{title}</h2>
        <p className="mt-3 max-w-2xl text-muted">{lead}</p>
      </div>

      <div className="admin-filters" aria-label={allLabel}>
        <button
          type="button"
          className="admin-chip"
          data-active={selectedId === "all"}
          onClick={() => onSelect("all")}
        >
          {allLabel}
        </button>
        {allItems.map((group) => (
          <button
            key={group.id}
            type="button"
            className="admin-chip"
            data-active={selectedId === group.id}
            onClick={() => onSelect(group.id)}
          >
            {locale === "en" ? group.name_en : group.name_ar}
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? <p className="text-muted">{t("noMatch")}</p> : null}

      {visibleItems.map((group) => {
        const tasks = group.members.flatMap((member) => member.tasks);
        const done = tasks.filter((task) => task.status === "completed").length;
        const late = tasks.filter((task) => taskIsLate(task.deadline, task.status, today)).length;
        const width = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);
        const leaderName = locale === "en" ? group.leader_en : group.leader_ar;
        const supervisorName = locale === "en" ? group.supervisor_en : group.supervisor_ar;

        return (
          <article key={group.id} className="panel p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl font-extrabold">
                  {locale === "en" ? group.name_en : group.name_ar}
                </h3>
                {leaderName ? (
                  <span className="leader-badge">
                    {t("leaderLabel")}: {leaderName}
                  </span>
                ) : null}
                {supervisorName ? (
                  <span className="leader-badge">
                    {t("supervisorLabel")}: {supervisorName}
                  </span>
                ) : null}
              </div>
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-muted">
                <span>
                  {tasks.length === 0
                    ? org("noTasks")
                    : org("progress", { done, total: tasks.length })}
                </span>
                {late > 0 ? <LateMark count={late} /> : null}
              </p>
            </div>

            <div className="org-progress mt-3" aria-hidden="true">
              <span style={{ width: `${width}%` }} />
            </div>

            {group.members.length === 0 ? (
              <p className="mt-4 text-muted">{t("emptyGroup")}</p>
            ) : (
              <div className="org-table mt-4">
                <div className="org-head">
                  <span>{org("member")}</span>
                  <span>{org("role")}</span>
                  <span>{org("task")}</span>
                  <span>{org("status")}</span>
                  <span>{org("deadline")}</span>
                </div>
                {group.members.map((member) => {
                  const rows = member.tasks.length > 0 ? member.tasks : [null];
                  return rows.map((task, index) => {
                    const lateTask = task ? taskIsLate(task.deadline, task.status, today) : false;
                    return (
                      <div
                        className={lateTask ? "org-line org-line-late" : "org-line"}
                        key={task?.id ?? member.id}
                      >
                        <div className={index === 0 ? undefined : "hidden md:block"}>
                          <span className="org-label">{org("member")}</span>
                          <p className="font-extrabold">
                            {index === 0 ? (locale === "en" ? member.name_en : member.name_ar) : ""}
                          </p>
                          {index === 0 && member.notice_kind ? (
                            <MemberMark kind={member.notice_kind} note={member.notice} />
                          ) : null}
                        </div>
                        <div className={index === 0 ? undefined : "hidden md:block"}>
                          <span className="org-label">{org("role")}</span>
                          <p>
                            {index === 0
                              ? (locale === "en" ? member.role_en : member.role_ar) || org("none")
                              : ""}
                          </p>
                        </div>
                        <div className="flex items-start gap-3">
                          {task && !fallback ? (
                            <TaskCheck id={task.id} done={task.status === "completed"} />
                          ) : null}
                          <div>
                            <span className="org-label">{org("task")}</span>
                            <p className={task?.status === "completed" ? "org-task-done" : undefined}>
                              {task ? task.title : org("none")}
                            </p>
                          </div>
                        </div>
                        <div>
                          <span className="org-label">{org("status")}</span>
                          {task ? (
                            <Status value={task.status} label={org(task.status)} />
                          ) : (
                            <p>{org("none")}</p>
                          )}
                        </div>
                        <div>
                          <span className="org-label">{org("deadline")}</span>
                          <p>
                            {task?.deadline ? day(locale, task.deadline) : org("none")}
                            {lateTask ? <LateMark /> : null}
                          </p>
                        </div>
                      </div>
                    );
                  });
                })}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function MemberMark({ kind, note }: { kind: "warning" | "promotion"; note: string }) {
  const org = useTranslations("org");
  return (
    <p className={`org-mark org-mark-${kind}`}>
      <NoticeIcon kind={kind} />
      {org(kind)}
      {note ? <span>{note}</span> : null}
    </p>
  );
}

function Status({ value, label }: { value: OrgStatus; label: string }) {
  return <span className={`org-status org-status-${value}`}>{label}</span>;
}

function TaskCheck({ id, done }: { id: string; done: boolean }) {
  const org = useTranslations("org");
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      className="org-check"
      aria-pressed={done}
      aria-label={done ? org("completed") : org("markDone")}
      disabled={pending}
      onClick={() => {
        start(async () => {
          await completeLeaderTask(id, !done);
          router.refresh();
        });
      }}
    >
      <span aria-hidden="true">{done ? "✓" : ""}</span>
      <span>{done ? org("completed") : org("doneWord")}</span>
    </button>
  );
}
