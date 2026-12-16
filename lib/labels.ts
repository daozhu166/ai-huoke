export const STATUSES = ["new", "contacted", "replied", "meeting", "won", "lost"] as const;
export type LeadStatus = (typeof STATUSES)[number];

export const ROLES = ["owner", "admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "新线索",
  contacted: "已联系",
  replied: "已回复",
  meeting: "约见",
  won: "赢单",
  lost: "丢单",
};

const ROLE_LABELS: Record<Role, string> = {
  owner: "所有者",
  admin: "管理员",
  member: "成员",
  viewer: "查看者",
};

export function isStatus(value: string): value is LeadStatus {
  return (STATUSES as readonly string[]).includes(value);
}

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function statusLabel(status: string): string {
  return isStatus(status) ? STATUS_LABELS[status] : status;
}

export function roleLabel(role: string): string {
  return isRole(role) ? ROLE_LABELS[role] : role;
}

export function sourceLabel(source: string): string {
  if (source === "catalog") return "示例库";
  if (source === "csv") return "CSV 导入";
  if (source === "manual") return "手工添加";
  return source || "未标明";
}

export function canWrite(role: Role): boolean {
  return role === "owner" || role === "admin" || role === "member";
}

export function canAdmin(role: Role): boolean {
  return role === "owner" || role === "admin";
}

export function roleChangeError(actor: Role, target: Role, next: Role, samePerson: boolean): string | null {
  if (!canAdmin(actor)) return "需要管理员或所有者权限。";
  if (samePerson) return "不能修改自己的角色。";
  if (target === "owner" || next === "owner") return "所有者角色不能在这里变更。";
  if (next !== "admin" && next !== "member" && next !== "viewer") return "未知角色。";
  return null;
}
