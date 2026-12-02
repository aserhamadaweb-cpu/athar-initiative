import type { OrgNotice, OrgStatus, OrgTask } from "@/lib/org";

export type LeaderKind = "leadership" | "governorate";

export type LeaderMember = {
  id: string;
  name_ar: string;
  name_en: string;
  role_ar: string;
  role_en: string;
  sort_order: number;
  notice_kind: OrgNotice | null;
  notice: string;
  tasks: OrgTask[];
};

export type LeaderGroup = {
  id: string;
  kind: LeaderKind;
  name_ar: string;
  name_en: string;
  leader_ar: string;
  leader_en: string;
  supervisor_ar: string;
  supervisor_en: string;
  sort_order: number;
  has_code?: boolean;
  members: LeaderMember[];
};

type RawTask = {
  id: string;
  title: string;
  status: string;
  deadline: string | null;
  sort_order: number;
};

type RawMember = {
  id: string;
  name_ar: string;
  name_en: string;
  role_ar: string | null;
  role_en: string | null;
  sort_order: number;
  notice_kind: string | null;
  notice: string | null;
  leader_tasks: RawTask[] | null;
};

type RawGroup = {
  id: string;
  kind: string;
  name_ar: string;
  name_en: string;
  leader_ar: string | null;
  leader_en: string | null;
  supervisor_ar: string | null;
  supervisor_en: string | null;
  sort_order: number;
  leader_members: RawMember[] | null;
};

function statusOf(value: string): OrgStatus {
  if (value === "in_progress" || value === "completed") return value;
  return "assigned";
}

function noticeOf(value: string | null): OrgNotice | null {
  if (value === "warning" || value === "promotion") return value;
  return null;
}

function kindOf(value: string): LeaderKind {
  return value === "leadership" ? "leadership" : "governorate";
}

function byOrder<T extends { sort_order: number }>(rows: T[]) {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order);
}

export function shapeLeaders(rows: RawGroup[] | null, codedIds?: Set<string>): LeaderGroup[] {
  return byOrder(rows ?? []).map((group) => ({
    id: group.id,
    kind: kindOf(group.kind),
    name_ar: group.name_ar,
    name_en: group.name_en,
    leader_ar: group.leader_ar?.trim() ?? "",
    leader_en: group.leader_en?.trim() ?? "",
    supervisor_ar: group.supervisor_ar?.trim() ?? "",
    supervisor_en: group.supervisor_en?.trim() ?? "",
    sort_order: group.sort_order,
    has_code: codedIds ? codedIds.has(group.id) : undefined,
    members: byOrder(group.leader_members ?? []).map((member) => ({
      id: member.id,
      name_ar: member.name_ar,
      name_en: member.name_en,
      role_ar: member.role_ar?.trim() ?? "",
      role_en: member.role_en?.trim() ?? "",
      sort_order: member.sort_order,
      notice_kind: noticeOf(member.notice_kind),
      notice: member.notice?.trim() ?? "",
      tasks: byOrder(member.leader_tasks ?? []).map((task) => ({
        id: task.id,
        title: task.title,
        status: statusOf(task.status),
        deadline: task.deadline,
        sort_order: task.sort_order,
      })),
    })),
  }));
}

export const leadersSelect = `
  id, kind, name_ar, name_en, leader_ar, leader_en, supervisor_ar, supervisor_en, sort_order,
  leader_members (
    id, name_ar, name_en, role_ar, role_en, sort_order, notice_kind, notice,
    leader_tasks ( id, title, status, deadline, sort_order )
  )
`;

function seedMember(
  groupId: string,
  index: number,
  name_ar: string,
  name_en: string,
  role_ar = "عضو",
  role_en = "Member",
): LeaderMember {
  return {
    id: `seed-${groupId}-${index}`,
    name_ar,
    name_en,
    role_ar,
    role_en,
    sort_order: index,
    notice_kind: null,
    notice: "",
    tasks: [],
  };
}

export const fallbackLeaderGroups: LeaderGroup[] = [
  {
    id: "seed-branch",
    kind: "leadership",
    name_ar: "ليدرز الفروع",
    name_en: "Branch Leaders",
    leader_ar: "",
    leader_en: "",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 1,
    members: [
      seedMember("branch", 1, "فاطمة سيد", "Fatma Sayed", "ليدر اللغات", "Languages Leader"),
      seedMember("branch", 2, "زياد", "Ziad", "ليدر المهارات", "Skills Leader"),
    ],
  },
  {
    id: "seed-lang",
    kind: "leadership",
    name_ar: "تيتشرز اللغات",
    name_en: "Language Teachers",
    leader_ar: "",
    leader_en: "",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 2,
    members: [
      seedMember("lang", 1, "مس مريم", "Ms. Mariam", "إنجليزي", "English"),
      seedMember("lang", 2, "مستر هشام", "Mr. Hesham", "إسباني", "Spanish"),
    ],
  },
  {
    id: "seed-skills",
    kind: "leadership",
    name_ar: "تيتشرز المهارات",
    name_en: "Skills Teachers",
    leader_ar: "",
    leader_en: "",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 3,
    members: [],
  },
  {
    id: "seed-gov-leaders",
    kind: "leadership",
    name_ar: "ليدرز المحافظات",
    name_en: "Governorate Leaders",
    leader_ar: "",
    leader_en: "",
    supervisor_ar: "أستاذ مصطفى",
    supervisor_en: "Mr. Mostafa",
    sort_order: 4,
    members: [
      seedMember("gov", 1, "ريماس", "Rimas", "ليدر الجيزة", "Giza Leader"),
      seedMember("gov", 2, "فاطمة", "Fatma", "ليدر القليوبية", "Qalyubia Leader"),
      seedMember("gov", 3, "محمود", "Mahmoud", "ليدر المنيا", "Minya Leader"),
      seedMember("gov", 4, "أدم", "Adam", "ليدر الغربية", "Gharbia Leader"),
      seedMember("gov", 5, "هايدي", "Haidy", "ليدر القاهرة", "Cairo Leader"),
      seedMember("gov", 6, "منة", "Menna", "ليدر الفيوم", "Fayoum Leader"),
    ],
  },
  {
    id: "seed-assiut",
    kind: "governorate",
    name_ar: "محافظة أسيوط",
    name_en: "Assiut Governorate",
    leader_ar: "مريم",
    leader_en: "Mariam",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 5,
    members: [
      seedMember("assiut", 1, "سارة حمدي", "Sara Hamdy"),
      seedMember("assiut", 2, "رحمة جمال كيلاني", "Rahma Gamal Kilany"),
      seedMember("assiut", 3, "نورهان الشافعي", "Nourhan El-Shafei"),
      seedMember("assiut", 4, "إسراء أحمد", "Esraa Ahmed"),
    ],
  },
  {
    id: "seed-gharbia",
    kind: "governorate",
    name_ar: "محافظة الغربية",
    name_en: "Gharbia Governorate",
    leader_ar: "أدم",
    leader_en: "Adam",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 6,
    members: [
      seedMember("gharbia", 1, "جنى كامل", "Gana Kamel"),
      seedMember("gharbia", 2, "ملك باهر", "Malak Baher"),
      seedMember("gharbia", 3, "بسملة", "Basmala"),
    ],
  },
  {
    id: "seed-qalyubia",
    kind: "governorate",
    name_ar: "محافظة القليوبية",
    name_en: "Qalyubia Governorate",
    leader_ar: "فاطمة",
    leader_en: "Fatma",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 7,
    members: [
      seedMember("qalyubia", 1, "محمد إبراهيم", "Mohamed Ibrahim"),
      seedMember("qalyubia", 2, "محمد أشرف", "Mohamed Ashraf"),
      seedMember("qalyubia", 3, "يوسف سامح", "Youssef Sameh"),
      seedMember("qalyubia", 4, "علي", "Ali"),
      seedMember("qalyubia", 5, "رانسي", "Ransy"),
    ],
  },
  {
    id: "seed-fayoum",
    kind: "governorate",
    name_ar: "محافظة الفيوم",
    name_en: "Fayoum Governorate",
    leader_ar: "منة",
    leader_en: "Menna",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 8,
    members: [
      seedMember("fayoum", 1, "أحمد ماهر", "Ahmed Maher"),
      seedMember("fayoum", 2, "محمد محمود", "Mohamed Mahmoud"),
      seedMember("fayoum", 3, "هنادا أحمد", "Hanada Ahmed"),
      seedMember("fayoum", 4, "جنا أحمد", "Gana Ahmed"),
      seedMember("fayoum", 5, "مريم طارق", "Mariam Tarek"),
      seedMember("fayoum", 6, "ياسمين فؤاد", "Yasmin Fouad"),
      seedMember("fayoum", 7, "حنين سيد", "Haneen Sayed"),
      seedMember("fayoum", 8, "ضحى عماد", "Doha Emad"),
    ],
  },
  {
    id: "seed-cairo",
    kind: "governorate",
    name_ar: "محافظة القاهرة",
    name_en: "Cairo Governorate",
    leader_ar: "هايدي",
    leader_en: "Haidy",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 9,
    members: [
      seedMember("cairo", 1, "عمار مجدي", "Ammar Magdy"),
      seedMember("cairo", 2, "سجدة سامي", "Sagda Samy"),
      seedMember("cairo", 3, "ريم", "Reem"),
    ],
  },
  {
    id: "seed-giza",
    kind: "governorate",
    name_ar: "محافظة الجيزة",
    name_en: "Giza Governorate",
    leader_ar: "ريماس",
    leader_en: "Rimas",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 10,
    members: [],
  },
  {
    id: "seed-minya",
    kind: "governorate",
    name_ar: "محافظة المنيا",
    name_en: "Minya Governorate",
    leader_ar: "محمود",
    leader_en: "Mahmoud",
    supervisor_ar: "",
    supervisor_en: "",
    sort_order: 11,
    members: [],
  },
];
