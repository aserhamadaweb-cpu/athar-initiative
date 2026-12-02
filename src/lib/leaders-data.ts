import { createAdminSupabase } from "@/lib/admin-supabase";
import { fallbackLeaderGroups, leadersSelect, shapeLeaders, type LeaderGroup } from "@/lib/leaders";

export type LeaderManageSnapshot = {
  groups: LeaderGroup[];
  error: boolean;
  needsSetup: boolean;
};

export async function loadLeaderManageData(onlyGroupId?: string | null): Promise<LeaderManageSnapshot> {
  const supabase = createAdminSupabase();
  if (!supabase) return { groups: [], error: true, needsSetup: false };

  let query = supabase.from("leader_groups").select(leadersSelect).order("sort_order", { ascending: true });
  if (onlyGroupId) query = query.eq("id", onlyGroupId);

  const [groupsRes, codesRes] = await Promise.all([
    query,
    onlyGroupId ? Promise.resolve({ data: [], error: null }) : supabase.from("leader_codes").select("group_id"),
  ]);

  if (groupsRes.error) {
    console.error("leader manage load", groupsRes.error.message);
    return { groups: fallbackLeaderGroups, error: true, needsSetup: true };
  }

  const codedIds = new Set((codesRes.data ?? []).map((row: { group_id: string }) => row.group_id));
  return {
    groups: shapeLeaders(groupsRes.data, onlyGroupId ? undefined : codedIds),
    error: false,
    needsSetup: false,
  };
}

export async function loadLeaderGroupOptions(): Promise<{ id: string; kind: string; name_ar: string; name_en: string; leader_ar: string; leader_en: string }[]> {
  const supabase = createAdminSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("leader_groups")
    .select("id, kind, name_ar, name_en, leader_ar, leader_en")
    .order("sort_order", { ascending: true });

  if (error || !data || data.length === 0) {
    return fallbackLeaderGroups.map((g) => ({
      id: g.id,
      kind: g.kind,
      name_ar: g.name_ar,
      name_en: g.name_en,
      leader_ar: g.leader_ar,
      leader_en: g.leader_en,
    }));
  }

  return data;
}
