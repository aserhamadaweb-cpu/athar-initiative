-- Leadership groups, governorate teams, members, tasks, and per-leader passcodes.
-- Public read for groups/members/tasks; all writes and passcode reads require private.is_admin().

create table if not exists public.leader_groups (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'governorate',
  name_ar text not null,
  name_en text not null,
  leader_ar text not null default '',
  leader_en text not null default '',
  supervisor_ar text not null default '',
  supervisor_en text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint leader_groups_kind_chk check (kind in ('leadership', 'governorate')),
  constraint leader_groups_name_ar_len check (char_length(name_ar) between 2 and 80),
  constraint leader_groups_name_en_len check (char_length(name_en) between 2 and 80),
  constraint leader_groups_leader_ar_len check (char_length(leader_ar) <= 80),
  constraint leader_groups_leader_en_len check (char_length(leader_en) <= 80),
  constraint leader_groups_supervisor_ar_len check (char_length(supervisor_ar) <= 80),
  constraint leader_groups_supervisor_en_len check (char_length(supervisor_en) <= 80),
  constraint leader_groups_sort_chk check (sort_order between 0 and 999)
);

create table if not exists public.leader_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.leader_groups(id) on delete cascade,
  name_ar text not null,
  name_en text not null,
  role_ar text not null default '',
  role_en text not null default '',
  notice_kind text,
  notice text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint leader_members_name_ar_len check (char_length(name_ar) between 2 and 80),
  constraint leader_members_name_en_len check (char_length(name_en) between 2 and 80),
  constraint leader_members_role_ar_len check (char_length(role_ar) <= 120),
  constraint leader_members_role_en_len check (char_length(role_en) <= 120),
  constraint leader_members_notice_kind_chk check (notice_kind is null or notice_kind in ('warning', 'promotion')),
  constraint leader_members_notice_len check (char_length(notice) <= 160),
  constraint leader_members_sort_chk check (sort_order between 0 and 999)
);

create table if not exists public.leader_tasks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.leader_members(id) on delete cascade,
  title text not null,
  status text not null default 'assigned',
  deadline date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint leader_tasks_title_len check (char_length(title) between 2 and 300),
  constraint leader_tasks_status_chk check (status in ('assigned', 'in_progress', 'completed')),
  constraint leader_tasks_sort_chk check (sort_order between 0 and 999)
);

create table if not exists public.leader_codes (
  group_id uuid primary key references public.leader_groups(id) on delete cascade,
  pass_hash text not null,
  updated_at timestamptz not null default now(),
  constraint leader_codes_hash_len check (char_length(pass_hash) between 10 and 300)
);

create index if not exists leader_groups_kind_sort_idx on public.leader_groups (kind, sort_order);
create index if not exists leader_members_group_idx on public.leader_members (group_id, sort_order);
create index if not exists leader_tasks_member_idx on public.leader_tasks (member_id, sort_order);

alter table public.leader_groups enable row level security;
alter table public.leader_members enable row level security;
alter table public.leader_tasks enable row level security;
alter table public.leader_codes enable row level security;

drop policy if exists "public read leader groups" on public.leader_groups;
create policy "public read leader groups"
on public.leader_groups for select to anon, authenticated
using (true);

drop policy if exists "admin insert leader groups" on public.leader_groups;
create policy "admin insert leader groups"
on public.leader_groups for insert to anon, authenticated
with check (private.is_admin());

drop policy if exists "admin update leader groups" on public.leader_groups;
create policy "admin update leader groups"
on public.leader_groups for update to anon, authenticated
using (private.is_admin())
with check (private.is_admin());

drop policy if exists "admin delete leader groups" on public.leader_groups;
create policy "admin delete leader groups"
on public.leader_groups for delete to anon, authenticated
using (private.is_admin());

drop policy if exists "public read leader members" on public.leader_members;
create policy "public read leader members"
on public.leader_members for select to anon, authenticated
using (true);

drop policy if exists "admin insert leader members" on public.leader_members;
create policy "admin insert leader members"
on public.leader_members for insert to anon, authenticated
with check (private.is_admin());

drop policy if exists "admin update leader members" on public.leader_members;
create policy "admin update leader members"
on public.leader_members for update to anon, authenticated
using (private.is_admin())
with check (private.is_admin());

drop policy if exists "admin delete leader members" on public.leader_members;
create policy "admin delete leader members"
on public.leader_members for delete to anon, authenticated
using (private.is_admin());

drop policy if exists "public read leader tasks" on public.leader_tasks;
create policy "public read leader tasks"
on public.leader_tasks for select to anon, authenticated
using (true);

drop policy if exists "admin insert leader tasks" on public.leader_tasks;
create policy "admin insert leader tasks"
on public.leader_tasks for insert to anon, authenticated
with check (private.is_admin());

drop policy if exists "admin update leader tasks" on public.leader_tasks;
create policy "admin update leader tasks"
on public.leader_tasks for update to anon, authenticated
using (private.is_admin())
with check (private.is_admin());

drop policy if exists "admin delete leader tasks" on public.leader_tasks;
create policy "admin delete leader tasks"
on public.leader_tasks for delete to anon, authenticated
using (private.is_admin());

drop policy if exists "admin read leader codes" on public.leader_codes;
create policy "admin read leader codes"
on public.leader_codes for select to anon, authenticated
using (private.is_admin());

drop policy if exists "admin insert leader codes" on public.leader_codes;
create policy "admin insert leader codes"
on public.leader_codes for insert to anon, authenticated
with check (private.is_admin());

drop policy if exists "admin update leader codes" on public.leader_codes;
create policy "admin update leader codes"
on public.leader_codes for update to anon, authenticated
using (private.is_admin())
with check (private.is_admin());

drop policy if exists "admin delete leader codes" on public.leader_codes;
create policy "admin delete leader codes"
on public.leader_codes for delete to anon, authenticated
using (private.is_admin());

grant select, insert, update, delete on public.leader_groups to anon, authenticated;
grant select, insert, update, delete on public.leader_members to anon, authenticated;
grant select, insert, update, delete on public.leader_tasks to anon, authenticated;
grant select, insert, update, delete on public.leader_codes to anon, authenticated;

do $$
declare
  g_branch uuid;
  g_lang uuid;
  g_skills uuid;
  g_gov_leaders uuid;
  g_assiut uuid;
  g_gharbia uuid;
  g_qalyubia uuid;
  g_fayoum uuid;
  g_cairo uuid;
  g_giza uuid;
  g_minya uuid;
begin
  if exists (select 1 from public.leader_groups) then
    return;
  end if;

  insert into public.leader_groups (kind, name_ar, name_en, sort_order)
  values ('leadership', 'ليدرز الفروع', 'Branch Leaders', 1)
  returning id into g_branch;

  insert into public.leader_groups (kind, name_ar, name_en, sort_order)
  values ('leadership', 'تيتشرز اللغات', 'Language Teachers', 2)
  returning id into g_lang;

  insert into public.leader_groups (kind, name_ar, name_en, sort_order)
  values ('leadership', 'تيتشرز المهارات', 'Skills Teachers', 3)
  returning id into g_skills;

  insert into public.leader_groups (kind, name_ar, name_en, supervisor_ar, supervisor_en, sort_order)
  values ('leadership', 'ليدرز المحافظات', 'Governorate Leaders', 'أستاذ مصطفى', 'Mr. Mostafa', 4)
  returning id into g_gov_leaders;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة أسيوط', 'Assiut Governorate', 'مريم', 'Mariam', 5)
  returning id into g_assiut;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة الغربية', 'Gharbia Governorate', 'أدم', 'Adam', 6)
  returning id into g_gharbia;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة القليوبية', 'Qalyubia Governorate', 'فاطمة', 'Fatma', 7)
  returning id into g_qalyubia;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة الفيوم', 'Fayoum Governorate', 'منة', 'Menna', 8)
  returning id into g_fayoum;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة القاهرة', 'Cairo Governorate', 'هايدي', 'Haidy', 9)
  returning id into g_cairo;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة الجيزة', 'Giza Governorate', 'ريماس', 'Rimas', 10)
  returning id into g_giza;

  insert into public.leader_groups (kind, name_ar, name_en, leader_ar, leader_en, sort_order)
  values ('governorate', 'محافظة المنيا', 'Minya Governorate', 'محمود', 'Mahmoud', 11)
  returning id into g_minya;

  insert into public.leader_members (group_id, name_ar, name_en, role_ar, role_en, sort_order) values
  (g_branch, 'فاطمة سيد', 'Fatma Sayed', 'ليدر اللغات', 'Languages Leader', 1),
  (g_branch, 'زياد', 'Ziad', 'ليدر المهارات', 'Skills Leader', 2),

  (g_lang, 'مس مريم', 'Ms. Mariam', 'إنجليزي', 'English', 1),
  (g_lang, 'مستر هشام', 'Mr. Hesham', 'إسباني', 'Spanish', 2),

  (g_gov_leaders, 'ريماس', 'Rimas', 'ليدر الجيزة', 'Giza Leader', 1),
  (g_gov_leaders, 'فاطمة', 'Fatma', 'ليدر القليوبية', 'Qalyubia Leader', 2),
  (g_gov_leaders, 'محمود', 'Mahmoud', 'ليدر المنيا', 'Minya Leader', 3),
  (g_gov_leaders, 'أدم', 'Adam', 'ليدر الغربية', 'Gharbia Leader', 4),
  (g_gov_leaders, 'هايدي', 'Haidy', 'ليدر القاهرة', 'Cairo Leader', 5),
  (g_gov_leaders, 'منة', 'Menna', 'ليدر الفيوم', 'Fayoum Leader', 6),

  (g_assiut, 'سارة حمدي', 'Sara Hamdy', 'عضو', 'Member', 1),
  (g_assiut, 'رحمة جمال كيلاني', 'Rahma Gamal Kilany', 'عضو', 'Member', 2),
  (g_assiut, 'نورهان الشافعي', 'Nourhan El-Shafei', 'عضو', 'Member', 3),
  (g_assiut, 'إسراء أحمد', 'Esraa Ahmed', 'عضو', 'Member', 4),

  (g_gharbia, 'جنى كامل', 'Gana Kamel', 'عضو', 'Member', 1),
  (g_gharbia, 'ملك باهر', 'Malak Baher', 'عضو', 'Member', 2),
  (g_gharbia, 'بسملة', 'Basmala', 'عضو', 'Member', 3),

  (g_qalyubia, 'محمد إبراهيم', 'Mohamed Ibrahim', 'عضو', 'Member', 1),
  (g_qalyubia, 'محمد أشرف', 'Mohamed Ashraf', 'عضو', 'Member', 2),
  (g_qalyubia, 'يوسف سامح', 'Youssef Sameh', 'عضو', 'Member', 3),
  (g_qalyubia, 'علي', 'Ali', 'عضو', 'Member', 4),
  (g_qalyubia, 'رانسي', 'Ransy', 'عضو', 'Member', 5),

  (g_fayoum, 'أحمد ماهر', 'Ahmed Maher', 'عضو', 'Member', 1),
  (g_fayoum, 'محمد محمود', 'Mohamed Mahmoud', 'عضو', 'Member', 2),
  (g_fayoum, 'هنادا أحمد', 'Hanada Ahmed', 'عضو', 'Member', 3),
  (g_fayoum, 'جنا أحمد', 'Gana Ahmed', 'عضو', 'Member', 4),
  (g_fayoum, 'مريم طارق', 'Mariam Tarek', 'عضو', 'Member', 5),
  (g_fayoum, 'ياسمين فؤاد', 'Yasmin Fouad', 'عضو', 'Member', 6),
  (g_fayoum, 'حنين سيد', 'Haneen Sayed', 'عضو', 'Member', 7),
  (g_fayoum, 'ضحى عماد', 'Doha Emad', 'عضو', 'Member', 8),

  (g_cairo, 'عمار مجدي', 'Ammar Magdy', 'عضو', 'Member', 1),
  (g_cairo, 'سجدة سامي', 'Sagda Samy', 'عضو', 'Member', 2),
  (g_cairo, 'ريم', 'Reem', 'عضو', 'Member', 3);
end $$;
