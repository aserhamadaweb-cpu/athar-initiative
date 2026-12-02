"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  deleteLeaderGroup,
  deleteLeaderMember,
  deleteLeaderTask,
  leaderLogout,
  saveLeaderGroup,
  saveLeaderMember,
  saveLeaderTask,
  setLeaderNotice,
  setLeaderPasscode,
} from "@/app/actions/leaders";
import { LateMark } from "@/components/teams/LateMark";
import { NoticeIcon } from "@/components/teams/NoticeIcon";
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminResult } from "@/lib/admin-types";
import type { LeaderGroup, LeaderKind, LeaderMember } from "@/lib/leaders";
import { localToday, taskIsLate, type OrgNotice, type OrgStatus, type OrgTask } from "@/lib/org";

const initial: AdminResult = { status: "idle" };

function fieldSnapshot(form: HTMLFormElement) {
  return [
    ...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      "input[name], select[name], textarea[name]",
    ),
  ]
    .filter((field) => !field.name.startsWith("$"))
    .map((field) => `${field.name}=${field.value}`)
    .join("\n");
}

function QuietForm({
  action,
  onDone,
  className,
  stored = false,
  children,
}: {
  action: (prev: AdminResult, formData: FormData) => Promise<AdminResult>;
  onDone?: (id?: string) => void;
  className?: string;
  stored?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("admin");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const baseline = useRef("");
  const handled = useRef(initial);
  const [saved, setSaved] = useState(stored);
  const [state, run, pending] = useActionState(action, initial);

  useLayoutEffect(() => {
    if (formRef.current) baseline.current = fieldSnapshot(formRef.current);
  }, []);

  useEffect(() => {
    if (state.status !== "ok" || handled.current === state) return;
    handled.current = state;
    if (formRef.current) baseline.current = fieldSnapshot(formRef.current);
    setSaved(true);
    onDone?.(state.id);
    router.refresh();
  }, [onDone, router, state]);

  const message =
    state.status === "error"
      ? state.code === "validation"
        ? t("errorValidation")
        : state.code === "auth"
          ? t("errorAuth")
          : t("errorSave")
      : null;

  return (
    <form
      ref={formRef}
      action={run}
      className={className}
      onInput={(event) => {
        const form = event.currentTarget;
        setSaved(stored && fieldSnapshot(form) === baseline.current);
      }}
    >
      {children}
      {message ? (
        <p role="alert" className="font-bold">
          {message}
        </p>
      ) : null}
      <button className="btn btn-primary md:justify-self-start" disabled={pending} aria-live="polite">
        {pending ? t("working") : saved ? t("savedNow") : t("save")}
      </button>
    </form>
  );
}

function Remove({
  id,
  action,
  label,
  confirmText,
}: {
  id: string;
  action: (id: string) => Promise<AdminResult>;
  label?: string;
  confirmText?: string;
}) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  return (
    <div>
      <button
        type="button"
        className="btn org-delete"
        disabled={pending}
        onClick={() => {
          if (!confirm(confirmText ?? t("confirmDelete"))) return;
          start(async () => {
            const result = await action(id);
            if (result.status === "ok") {
              router.refresh();
              return;
            }
            setMessage(result.code === "auth" ? t("errorAuth") : t("errorSave"));
          });
        }}
      >
        {pending ? t("working") : (label ?? t("delete"))}
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}

function StatusSelect({ value }: { value?: OrgStatus }) {
  const t = useTranslations("admin");
  const org = useTranslations("org");
  return (
    <label className="field">
      {t("taskStatus")}
      <select name="status" defaultValue={value ?? "assigned"}>
        <option value="assigned">{org("assigned")}</option>
        <option value="in_progress">{org("in_progress")}</option>
        <option value="completed">{org("completed")}</option>
      </select>
    </label>
  );
}

function KindSelect({ value }: { value?: LeaderKind }) {
  const l = useTranslations("leaders");
  return (
    <label className="field">
      {l("kind")}
      <select name="kind" defaultValue={value ?? "governorate"}>
        <option value="governorate">{l("kindGovernorate")}</option>
        <option value="leadership">{l("kindLeadership")}</option>
      </select>
    </label>
  );
}

const subscribeNoop = () => () => {};

function useClientToday() {
  return useSyncExternalStore(subscribeNoop, localToday, () => "");
}

export function LeadersDesk({
  groups,
  isAdmin,
  backHref,
  logoutRedirect,
  error,
  needsSetup,
}: {
  groups: LeaderGroup[];
  isAdmin: boolean;
  backHref: "/leaders" | "/admin";
  logoutRedirect: "/leaders/manage" | "/admin/leaders";
  error?: boolean;
  needsSetup?: boolean;
}) {
  const t = useTranslations("admin");
  const l = useTranslations("leaders");
  const locale = useLocale();
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const [freshMember, setFreshMember] = useState(0);
  const [freshTask, setFreshTask] = useState<Record<string, number>>({});
  const today = useClientToday();
  const group = groups.find((item) => item.id === groupId) ?? groups[0] ?? null;
  const groupLate =
    group?.members
      .flatMap((member) => member.tasks)
      .filter((task) => taskIsLate(task.deadline, task.status, today)).length ?? 0;

  return (
    <div className="pb-16">
      <header className="shell pb-2 pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="kicker">ATHAR</p>
            <h1 className="display mt-3 text-4xl sm:text-5xl">
              {isAdmin ? l("deskTitle") : l("leaderDeskTitle")}
            </h1>
            <p className="mt-3 max-w-2xl text-muted">
              {isAdmin ? l("deskLead") : l("leaderDeskLead")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-line" href={backHref}>
              {backHref === "/admin" ? t("backDesk") : l("backLeaders")}
            </Link>
            <form action={leaderLogout}>
              <input type="hidden" name="redirectTo" value={logoutRedirect} />
              <input type="hidden" name="clearAdmin" value={isAdmin ? "1" : "0"} />
              <button className="btn btn-line">{t("logout")}</button>
            </form>
          </div>
        </div>
      </header>

      <div className="shell pt-6">
        {needsSetup ? <p className="panel mb-4 p-4 font-bold">{l("setupPending")}</p> : null}
        {error && !needsSetup ? <p className="panel mb-4 p-4 font-bold">{t("loadError")}</p> : null}

        <div className="org-desk">
          <aside className="grid content-start gap-3">
            {isAdmin ? (
              <QuietForm
                action={saveLeaderGroup}
                className="panel grid gap-3 p-4"
                onDone={(id) => {
                  if (id) setGroupId(id);
                }}
              >
                <p className="font-extrabold">{l("newGroup")}</p>
                <KindSelect />
                <label className="field">
                  {l("groupNameAr")}
                  <input name="name_ar" autoComplete="off" required />
                </label>
                <label className="field">
                  {l("groupNameEn")}
                  <input name="name_en" autoComplete="off" required />
                </label>
                <label className="field">
                  {l("leaderAr")}
                  <input name="leader_ar" autoComplete="off" />
                </label>
                <label className="field">
                  {l("leaderEn")}
                  <input name="leader_en" autoComplete="off" />
                </label>
                <input type="hidden" name="supervisor_ar" value="" />
                <input type="hidden" name="supervisor_en" value="" />
                <input type="hidden" name="sort_order" value={groups.length + 1} />
              </QuietForm>
            ) : null}

            <div className="panel grid gap-2 p-3">
              {groups.map((item) => {
                const name = locale === "en" ? item.name_en : item.name_ar;
                const leaderName = locale === "en" ? item.leader_en : item.leader_ar;
                const late = item.members
                  .flatMap((member) => member.tasks)
                  .filter((task) => taskIsLate(task.deadline, task.status, today)).length;
                return (
                  <div key={item.id} className="org-team-row">
                    <button
                      type="button"
                      className="admin-chip org-team-pick"
                      data-active={group?.id === item.id}
                      onClick={() => setGroupId(item.id)}
                    >
                      <span>
                        {name}
                        {leaderName ? ` · ${leaderName}` : ""}
                      </span>
                      <span className="flex items-center gap-1">
                        {late > 0 ? <LateMark count={late} /> : null}
                        <span>{item.members.length}</span>
                      </span>
                    </button>
                    {isAdmin && !needsSetup ? (
                      <Remove
                        id={item.id}
                        action={deleteLeaderGroup}
                        label={t("delete")}
                        confirmText={l("confirmGroup", { name })}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </aside>

          {group ? (
            <section className="grid gap-4">
              <div className="panel p-4 sm:p-5" key={group.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-extrabold">
                    {locale === "en" ? group.name_en : group.name_ar}
                  </h2>
                  {(locale === "en" ? group.leader_en : group.leader_ar) ? (
                    <span className="leader-badge">
                      {l("leaderLabel")}: {locale === "en" ? group.leader_en : group.leader_ar}
                    </span>
                  ) : null}
                  {groupLate > 0 ? <LateMark count={groupLate} /> : null}
                </div>

                {isAdmin && !needsSetup ? (
                  <>
                    <QuietForm
                      action={saveLeaderGroup}
                      stored
                      className="mt-4 grid gap-3 md:grid-cols-2 md:items-end"
                    >
                      <input type="hidden" name="id" value={group.id} />
                      <input type="hidden" name="sort_order" value={group.sort_order} />
                      <KindSelect value={group.kind} />
                      <div />
                      <label className="field">
                        {l("groupNameAr")}
                        <input name="name_ar" defaultValue={group.name_ar} autoComplete="off" required />
                      </label>
                      <label className="field">
                        {l("groupNameEn")}
                        <input name="name_en" defaultValue={group.name_en} autoComplete="off" required />
                      </label>
                      <label className="field">
                        {l("leaderAr")}
                        <input name="leader_ar" defaultValue={group.leader_ar} autoComplete="off" />
                      </label>
                      <label className="field">
                        {l("leaderEn")}
                        <input name="leader_en" defaultValue={group.leader_en} autoComplete="off" />
                      </label>
                      <label className="field">
                        {l("supervisorAr")}
                        <input name="supervisor_ar" defaultValue={group.supervisor_ar} autoComplete="off" />
                      </label>
                      <label className="field">
                        {l("supervisorEn")}
                        <input name="supervisor_en" defaultValue={group.supervisor_en} autoComplete="off" />
                      </label>
                    </QuietForm>

                    <PasscodeCard groupId={group.id} hasCode={Boolean(group.has_code)} />

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      <p className="text-sm text-muted">{l("deleteGroupNote")}</p>
                      <Remove
                        id={group.id}
                        action={deleteLeaderGroup}
                        label={l("deleteGroup")}
                        confirmText={l("confirmGroup", {
                          name: locale === "en" ? group.name_en : group.name_ar,
                        })}
                      />
                    </div>
                  </>
                ) : null}
              </div>

              {group.members.length === 0 ? <p className="text-muted">{l("emptyGroup")}</p> : null}

              {group.members.map((member) => (
                <MemberCard
                  key={member.id}
                  groupId={group.id}
                  member={member}
                  today={today}
                  readOnly={Boolean(needsSetup)}
                  taskKey={freshTask[member.id] ?? 0}
                  onTaskAdded={() =>
                    setFreshTask((current) => ({
                      ...current,
                      [member.id]: (current[member.id] ?? 0) + 1,
                    }))
                  }
                />
              ))}

              {!needsSetup ? (
                <QuietForm
                  key={`${group.id}-${freshMember}`}
                  action={saveLeaderMember}
                  className="panel grid gap-3 p-4 sm:p-5 md:grid-cols-2 md:items-end"
                  onDone={() => setFreshMember((value) => value + 1)}
                >
                  <p className="font-extrabold md:col-span-2">{l("addMemberHere")}</p>
                  <input type="hidden" name="group_id" value={group.id} />
                  <input
                    type="hidden"
                    name="sort_order"
                    value={(group.members.at(-1)?.sort_order ?? 0) + 1}
                  />
                  <label className="field">
                    {t("nameAr")}
                    <input name="name_ar" autoComplete="off" required />
                  </label>
                  <label className="field">
                    {t("nameEn")}
                    <input name="name_en" autoComplete="off" required />
                  </label>
                  <label className="field">
                    {t("roleAr")}
                    <input name="role_ar" defaultValue={group.kind === "governorate" ? "عضو" : ""} autoComplete="off" />
                  </label>
                  <label className="field">
                    {t("roleEn")}
                    <input name="role_en" defaultValue={group.kind === "governorate" ? "Member" : ""} autoComplete="off" />
                  </label>
                </QuietForm>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PasscodeCard({ groupId, hasCode }: { groupId: string; hasCode: boolean }) {
  const l = useTranslations("leaders");
  const t = useTranslations("admin");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const handled = useRef(initial);
  const [state, run, pending] = useActionState(setLeaderPasscode, initial);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (state.status !== "ok" || handled.current === state) return;
    handled.current = state;
    setSavedFlag(true);
    if (formRef.current) formRef.current.reset();
    router.refresh();
  }, [router, state]);

  const errorMessage =
    state.status === "error"
      ? state.code === "validation"
        ? l("passcodeErr")
        : t("errorSave")
      : null;

  return (
    <form
      ref={formRef}
      action={run}
      className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-[1fr_auto] md:items-end"
    >
      <input type="hidden" name="group_id" value={groupId} />
      <label className="field">
        <span className="flex flex-wrap items-center gap-2">
          <span>{l("passcodeTitle")}</span>
          <span className="admin-badge">
            {hasCode || savedFlag ? l("passcodeSet") : l("passcodeUnset")}
          </span>
        </span>
        <input
          name="passcode"
          type="password"
          minLength={4}
          maxLength={100}
          placeholder={l("passcodeLabel")}
          autoComplete="new-password"
          required
        />
      </label>
      <button className="btn btn-line" disabled={pending}>
        {pending ? t("working") : t("save")}
      </button>
      {savedFlag ? <p className="text-sm font-bold text-leaf md:col-span-2">{l("passcodeSaved")}</p> : null}
      {errorMessage ? (
        <p role="alert" className="font-bold md:col-span-2">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}

function MemberCard({
  groupId,
  member,
  today,
  readOnly,
  taskKey,
  onTaskAdded,
}: {
  groupId: string;
  member: LeaderMember;
  today: string;
  readOnly: boolean;
  taskKey: number;
  onTaskAdded: () => void;
}) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const memberName = locale === "en" ? member.name_en : member.name_ar;

  return (
    <article className="panel p-4 sm:p-5">
      {readOnly ? (
        <p className="font-extrabold">
          {memberName} — {(locale === "en" ? member.role_en : member.role_ar) || "—"}
        </p>
      ) : (
        <>
          <QuietForm action={saveLeaderMember} stored className="grid gap-3 md:grid-cols-2 md:items-end">
            <input type="hidden" name="id" value={member.id} />
            <input type="hidden" name="group_id" value={groupId} />
            <input type="hidden" name="sort_order" value={member.sort_order} />
            <label className="field">
              {t("nameAr")}
              <input name="name_ar" defaultValue={member.name_ar} autoComplete="off" required />
            </label>
            <label className="field">
              {t("nameEn")}
              <input name="name_en" defaultValue={member.name_en} autoComplete="off" required />
            </label>
            <label className="field">
              {t("roleAr")}
              <input name="role_ar" defaultValue={member.role_ar} autoComplete="off" />
            </label>
            <label className="field">
              {t("roleEn")}
              <input name="role_en" defaultValue={member.role_en} autoComplete="off" />
            </label>
            <Remove
              id={member.id}
              action={deleteLeaderMember}
              label={t("deleteMember")}
              confirmText={t("confirmMember", { name: memberName })}
            />
          </QuietForm>

          <MemberNotice key={`${member.notice_kind ?? "none"}:${member.notice}`} member={member} />

          <div className="mt-4 grid gap-3">
            {member.tasks.map((task) => (
              <TaskRow key={task.id} task={task} memberId={member.id} today={today} />
            ))}
            <QuietForm
              key={taskKey}
              action={saveLeaderTask}
              className="org-task-form"
              onDone={onTaskAdded}
            >
              <input type="hidden" name="member_id" value={member.id} />
              <input
                type="hidden"
                name="sort_order"
                value={(member.tasks.at(-1)?.sort_order ?? 0) + 1}
              />
              <label className="field">
                {t("newTask")}
                <input name="title" autoComplete="off" required />
              </label>
              <StatusSelect />
              <label className="field">
                {t("deadline")}
                <input name="deadline" type="date" />
              </label>
            </QuietForm>
          </div>
        </>
      )}
    </article>
  );
}

function MemberNotice({ member }: { member: LeaderMember }) {
  const t = useTranslations("admin");
  const org = useTranslations("org");
  const locale = useLocale();
  const memberName = locale === "en" ? member.name_en : member.name_ar;
  const router = useRouter();
  const [note, setNote] = useState(member.notice);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  function apply(kind: OrgNotice | "") {
    if (kind === "warning" && !confirm(t("confirmWarning", { name: memberName }))) return;
    if (kind === "promotion" && !confirm(t("confirmPromotion", { name: memberName }))) return;
    start(async () => {
      const result = await setLeaderNotice(member.id, kind, kind ? note : "");
      if (result.status === "ok") {
        setMessage("");
        router.refresh();
        return;
      }
      setMessage(
        result.code === "auth"
          ? t("errorAuth")
          : result.code === "validation"
            ? t("errorValidation")
            : t("errorSave"),
      );
    });
  }

  return (
    <div className="org-notice-edit">
      {member.notice_kind ? (
        <p className={`org-mark org-mark-${member.notice_kind}`}>
          <NoticeIcon kind={member.notice_kind} />
          {org(member.notice_kind)}
          {member.notice ? <span>{member.notice}</span> : null}
        </p>
      ) : null}
      <label className="field">
        {t("noticeNote")}
        <input
          value={note}
          maxLength={160}
          autoComplete="off"
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button type="button" className="btn org-warn" disabled={pending} onClick={() => apply("warning")}>
        <NoticeIcon kind="warning" />
        {pending ? t("working") : t("giveWarning")}
      </button>
      <button type="button" className="btn org-promote" disabled={pending} onClick={() => apply("promotion")}>
        <NoticeIcon kind="promotion" />
        {pending ? t("working") : t("givePromotion")}
      </button>
      {member.notice_kind ? (
        <button type="button" className="btn btn-line" disabled={pending} onClick={() => apply("")}>
          {t("clearNotice")}
        </button>
      ) : null}
      {message ? (
        <p role="alert" className="w-full font-bold">
          {message}
        </p>
      ) : null}
    </div>
  );
}

function TaskRow({ task, memberId, today }: { task: OrgTask; memberId: string; today: string }) {
  const t = useTranslations("admin");
  const late = taskIsLate(task.deadline, task.status, today);
  return (
    <div className={late ? "org-task-edit org-task-late" : "org-task-edit"}>
      <QuietForm action={saveLeaderTask} stored className="org-task-form">
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="member_id" value={memberId} />
        <input type="hidden" name="sort_order" value={task.sort_order} />
        <label className="field">
          {t("taskTitle")}
          <input name="title" defaultValue={task.title} autoComplete="off" required />
        </label>
        <StatusSelect value={task.status} />
        <label className="field">
          <span className="flex flex-wrap items-center gap-2">
            {t("deadline")}
            {late ? <LateMark /> : null}
          </span>
          <input name="deadline" type="date" defaultValue={task.deadline ?? ""} />
        </label>
      </QuietForm>
      <Remove
        id={task.id}
        action={deleteLeaderTask}
        label={t("deleteTask")}
        confirmText={t("confirmTask", { name: task.title })}
      />
    </div>
  );
}
