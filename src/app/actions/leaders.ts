"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import {
  clearAdminSession,
  clearLeaderSession,
  hashPasscode,
  passwordsMatch,
  readAdminSession,
  readLeaderSession,
  readMemberSession,
  verifyPasscode,
  writeAdminSession,
  writeLeaderSession,
} from "@/lib/admin-session";
import { createAdminSupabase } from "@/lib/admin-supabase";
import type { AdminResult } from "@/lib/admin-types";

const fails = new Map<string, { count: number; reset: number }>();

function bad(code: NonNullable<AdminResult["code"]>): AdminResult {
  return { status: "error", code };
}

async function clientIp() {
  const requestHeaders = await headers();
  return (
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "local"
  );
}

function limited(ip: string) {
  const row = fails.get(ip);
  if (!row) return false;
  if (Date.now() > row.reset) {
    fails.delete(ip);
    return false;
  }
  return row.count >= 5;
}

function recordFailure(ip: string) {
  const now = Date.now();
  const row = fails.get(ip);
  if (!row || now > row.reset) {
    fails.set(ip, { count: 1, reset: now + 30 * 60 * 1000 });
    return;
  }
  row.count += 1;
}

function text(value: FormDataEntryValue | null, min: number, max: number) {
  const raw = String(value ?? "").replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
  const clean = raw.replace(/[ \t\f\v]+/g, " ");
  if (clean.length < min || clean.length > max) return null;
  return clean;
}

function uuid(value: FormDataEntryValue | string | null) {
  const raw = String(value ?? "");
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)
    ? raw
    : null;
}

function sortOrder(value: FormDataEntryValue | null) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 999) return null;
  return number;
}

function taskStatus(value: FormDataEntryValue | null) {
  const raw = String(value ?? "");
  if (raw === "assigned" || raw === "in_progress" || raw === "completed") return raw;
  return null;
}

function deadline(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return raw;
}

async function resolveScope(): Promise<{ isAdmin: boolean; groupId: string | null } | null> {
  if (await readAdminSession()) return { isAdmin: true, groupId: null };
  const leader = await readLeaderSession();
  if (leader) return { isAdmin: false, groupId: leader.groupId };
  return null;
}

export async function leaderLogin(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const ip = await clientIp();
  if (limited(ip)) return bad("limited");

  const target = String(formData.get("group_id") ?? "");
  const password = String(formData.get("password") ?? "");
  const sessionSecret = process.env.ADMIN_SESSION_SECRET ?? "";

  if (!password || password.length > 100 || !sessionSecret) {
    recordFailure(ip);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return bad(limited(ip) ? "limited" : "bad");
  }

  if (target === "__admin__") {
    const expected = process.env.ADMIN_PASSWORD ?? "";
    if (!expected || !passwordsMatch(password, expected)) {
      recordFailure(ip);
      await new Promise((resolve) => setTimeout(resolve, 600));
      return bad(limited(ip) ? "limited" : "bad");
    }
    fails.delete(ip);
    await clearLeaderSession();
    await writeAdminSession();
    return { status: "ok" };
  }

  const groupId = uuid(target);
  const supabase = createAdminSupabase();
  if (!groupId || !supabase) {
    recordFailure(ip);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return bad(limited(ip) ? "limited" : "bad");
  }

  const { data } = await supabase
    .from("leader_codes")
    .select("pass_hash")
    .eq("group_id", groupId)
    .maybeSingle();

  if (!data?.pass_hash || !verifyPasscode(password, data.pass_hash)) {
    recordFailure(ip);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return bad(limited(ip) ? "limited" : "bad");
  }

  fails.delete(ip);
  await writeLeaderSession(groupId);
  return { status: "ok" };
}

export async function leaderLogout(formData?: FormData) {
  const isAdmin = await readAdminSession();
  await clearLeaderSession();
  if (isAdmin && String(formData?.get("clearAdmin") ?? "") === "1") {
    await clearAdminSession();
  }
  const locale = await getLocale();
  const raw = String(formData?.get("redirectTo") ?? "");
  const path = raw === "/admin/leaders" ? "/admin/leaders" : "/leaders/manage";
  redirect(locale === "ar" ? `/ar${path}` : path);
}

export async function completeLeaderTask(id: string, done: boolean): Promise<AdminResult> {
  const taskId = uuid(id);
  if (!taskId) return bad("validation");

  const isMember = await readMemberSession();
  const isAdmin = await readAdminSession();
  const leader = await readLeaderSession();
  if (!isMember && !isAdmin && !leader) return bad("auth");

  const supabase = createAdminSupabase();
  if (!supabase) return bad("save");

  if (!isMember && !isAdmin && leader) {
    const { data: taskRow } = await supabase
      .from("leader_tasks")
      .select("member_id, leader_members!inner(group_id)")
      .eq("id", taskId)
      .maybeSingle();
    const rowGroup = (taskRow as { leader_members?: { group_id?: string } } | null)?.leader_members?.group_id;
    if (rowGroup !== leader.groupId) return bad("auth");
  }

  const result = await supabase
    .from("leader_tasks")
    .update({ status: done ? "completed" : "assigned" })
    .eq("id", taskId)
    .select("id");

  if (result.error || !result.data?.length) return bad("save");
  updateTag("leaders");
  return { status: "ok" };
}

export async function saveLeaderGroup(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  if (!(await readAdminSession())) return bad("auth");
  const supabase = createAdminSupabase();
  if (!supabase) return bad("save");

  const kindRaw = String(formData.get("kind") ?? "governorate");
  const kind = kindRaw === "leadership" || kindRaw === "governorate" ? kindRaw : null;
  const nameAr = text(formData.get("name_ar"), 2, 80);
  const nameEn = text(formData.get("name_en"), 2, 80);
  const leaderAr = text(formData.get("leader_ar"), 0, 80);
  const leaderEn = text(formData.get("leader_en"), 0, 80);
  const supervisorAr = text(formData.get("supervisor_ar"), 0, 80);
  const supervisorEn = text(formData.get("supervisor_en"), 0, 80);
  const order = sortOrder(formData.get("sort_order"));
  if (!kind || !nameAr || !nameEn || leaderAr === null || leaderEn === null || supervisorAr === null || supervisorEn === null || order === null) {
    return bad("validation");
  }

  const row = {
    kind,
    name_ar: nameAr,
    name_en: nameEn,
    leader_ar: leaderAr,
    leader_en: leaderEn,
    supervisor_ar: supervisorAr,
    supervisor_en: supervisorEn,
    sort_order: order,
  };
  const id = String(formData.get("id") ?? "");
  const result = id
    ? await supabase.from("leader_groups").update(row).eq("id", uuid(id) ?? "").select("id")
    : await supabase.from("leader_groups").insert(row).select("id");

  if (result.error || !result.data?.length) {
    console.error("save leader group", result.error?.message);
    return bad("save");
  }

  updateTag("leaders");
  return { status: "ok", id: result.data[0].id };
}

export async function deleteLeaderGroup(id: string): Promise<AdminResult> {
  if (!(await readAdminSession())) return bad("auth");
  const supabase = createAdminSupabase();
  const groupId = uuid(id);
  if (!supabase || !groupId) return bad("auth");
  const result = await supabase.from("leader_groups").delete().eq("id", groupId).select("id");
  if (result.error || !result.data?.length) return bad("save");
  updateTag("leaders");
  return { status: "ok" };
}

export async function setLeaderPasscode(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  if (!(await readAdminSession())) return bad("auth");
  const supabase = createAdminSupabase();
  const groupId = uuid(formData.get("group_id"));
  const passcode = String(formData.get("passcode") ?? "").trim();
  if (!supabase || !groupId) return bad("auth");
  if (passcode.length < 4 || passcode.length > 100) return bad("validation");

  const passHash = hashPasscode(passcode);
  const result = await supabase
    .from("leader_codes")
    .upsert({ group_id: groupId, pass_hash: passHash, updated_at: new Date().toISOString() }, { onConflict: "group_id" })
    .select("group_id");

  if (result.error || !result.data?.length) {
    console.error("set leader passcode", result.error?.message);
    return bad("save");
  }

  return { status: "ok" };
}

export async function saveLeaderMember(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const scope = await resolveScope();
  const supabase = createAdminSupabase();
  if (!scope || !supabase) return bad("auth");

  const groupId = uuid(formData.get("group_id"));
  const nameAr = text(formData.get("name_ar"), 2, 80);
  const nameEn = text(formData.get("name_en"), 2, 80);
  const roleAr = text(formData.get("role_ar"), 0, 120);
  const roleEn = text(formData.get("role_en"), 0, 120);
  const order = sortOrder(formData.get("sort_order"));
  if (!groupId || !nameAr || !nameEn || roleAr === null || roleEn === null || order === null) {
    return bad("validation");
  }
  if (!scope.isAdmin && scope.groupId !== groupId) return bad("auth");

  const row = {
    group_id: groupId,
    name_ar: nameAr,
    name_en: nameEn,
    role_ar: roleAr,
    role_en: roleEn,
    sort_order: order,
  };
  const id = String(formData.get("id") ?? "");
  let result;
  if (id) {
    const memberId = uuid(id);
    if (!memberId) return bad("validation");
    let query = supabase.from("leader_members").update(row).eq("id", memberId);
    if (!scope.isAdmin && scope.groupId) query = query.eq("group_id", scope.groupId);
    result = await query.select("id");
  } else {
    result = await supabase.from("leader_members").insert(row).select("id");
  }

  if (result.error || !result.data?.length) {
    console.error("save leader member", result.error?.message);
    return bad("save");
  }

  updateTag("leaders");
  return { status: "ok", id: result.data[0].id };
}

export async function setLeaderNotice(id: string, kind: string, note: string): Promise<AdminResult> {
  const scope = await resolveScope();
  const supabase = createAdminSupabase();
  const memberId = uuid(id);
  if (!scope || !supabase || !memberId) return bad("auth");

  const noticeKind = kind === "warning" || kind === "promotion" ? kind : kind === "" ? null : undefined;
  const notice = text(note, 0, 160);
  if (noticeKind === undefined || notice === null) return bad("validation");

  let query = supabase
    .from("leader_members")
    .update({ notice_kind: noticeKind, notice: noticeKind ? notice : "" })
    .eq("id", memberId);
  if (!scope.isAdmin && scope.groupId) query = query.eq("group_id", scope.groupId);

  const result = await query.select("id");
  if (result.error || !result.data?.length) {
    console.error("set leader notice", result.error?.message);
    return bad("save");
  }

  updateTag("leaders");
  return { status: "ok" };
}

export async function deleteLeaderMember(id: string): Promise<AdminResult> {
  const scope = await resolveScope();
  const supabase = createAdminSupabase();
  const memberId = uuid(id);
  if (!scope || !supabase || !memberId) return bad("auth");

  let query = supabase.from("leader_members").delete().eq("id", memberId);
  if (!scope.isAdmin && scope.groupId) query = query.eq("group_id", scope.groupId);
  const result = await query.select("id");
  if (result.error || !result.data?.length) return bad("save");
  updateTag("leaders");
  return { status: "ok" };
}

export async function saveLeaderTask(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const scope = await resolveScope();
  const supabase = createAdminSupabase();
  if (!scope || !supabase) return bad("auth");

  const memberId = uuid(formData.get("member_id"));
  const title = text(formData.get("title"), 2, 300);
  const status = taskStatus(formData.get("status"));
  const due = deadline(formData.get("deadline"));
  const order = sortOrder(formData.get("sort_order"));
  if (!memberId || !title || !status || due === undefined || order === null) return bad("validation");

  if (!scope.isAdmin && scope.groupId) {
    const { data: memberRow } = await supabase
      .from("leader_members")
      .select("group_id")
      .eq("id", memberId)
      .maybeSingle();
    if (memberRow?.group_id !== scope.groupId) return bad("auth");
  }

  const row = { member_id: memberId, title, status, deadline: due, sort_order: order };
  const id = String(formData.get("id") ?? "");
  let result;
  if (id) {
    const taskId = uuid(id);
    if (!taskId) return bad("validation");
    if (!scope.isAdmin && scope.groupId) {
      const { data: existingTask } = await supabase
        .from("leader_tasks")
        .select("leader_members!inner(group_id)")
        .eq("id", taskId)
        .maybeSingle();
      const existingGroup = (existingTask as { leader_members?: { group_id?: string } } | null)?.leader_members?.group_id;
      if (existingGroup !== scope.groupId) return bad("auth");
    }
    result = await supabase.from("leader_tasks").update(row).eq("id", taskId).select("id");
  } else {
    result = await supabase.from("leader_tasks").insert(row).select("id");
  }

  if (result.error || !result.data?.length) {
    console.error("save leader task", result.error?.message);
    return bad("save");
  }

  updateTag("leaders");
  return { status: "ok", id: result.data[0].id };
}

export async function deleteLeaderTask(id: string): Promise<AdminResult> {
  const scope = await resolveScope();
  const supabase = createAdminSupabase();
  const taskId = uuid(id);
  if (!scope || !supabase || !taskId) return bad("auth");

  if (!scope.isAdmin && scope.groupId) {
    const { data: existingTask } = await supabase
      .from("leader_tasks")
      .select("leader_members!inner(group_id)")
      .eq("id", taskId)
      .maybeSingle();
    const existingGroup = (existingTask as { leader_members?: { group_id?: string } } | null)?.leader_members?.group_id;
    if (existingGroup !== scope.groupId) return bad("auth");
  }

  const result = await supabase.from("leader_tasks").delete().eq("id", taskId).select("id");
  if (result.error || !result.data?.length) return bad("save");
  updateTag("leaders");
  return { status: "ok" };
}
