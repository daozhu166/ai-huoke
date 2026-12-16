export function asStr(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (value == null) return fallback;
  return String(value);
}

export function asNum(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function asInt(value: unknown): number | null {
  const number = asNum(value);
  if (number == null) return null;
  return Math.trunc(number);
}

export function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

export function asObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

export function clampText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

export function splitList(value: string, max = 12): string[] {
  const seen = new Set<string>();
  for (const part of value.split(/[,，、]/)) {
    const item = part.trim();
    if (!item || item.length > 40) continue;
    seen.add(item);
    if (seen.size >= max) break;
  }
  return [...seen];
}

export function shanghaiStamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const text = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${text} 北京时间`;
}

export function shanghaiToday(offset = 0): string {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = formatted.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function displayName(name: string, email: string): string {
  const trimmed = name.trim();
  if (trimmed) return trimmed;
  if (email.trim()) return email.trim();
  return "未命名成员";
}

export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, "\\$&")}%`;
}

export function personFirstName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[0] || name.trim() || "there";
}

export function idOk(value: string): boolean {
  return /^[A-Za-z0-9:_-]{1,80}$/.test(value);
}
