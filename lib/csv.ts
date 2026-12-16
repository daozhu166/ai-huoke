export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

export function toCsv(headers: string[], rows: string[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

const HEADER_ALIASES: Record<string, string> = {
  公司: "company",
  公司名称: "company",
  company: "company",
  company_name: "company",
  行业: "industry",
  industry: "industry",
  城市: "city",
  city: "city",
  州: "state",
  地区: "state",
  state: "state",
  门店数: "units",
  门店: "units",
  units: "units",
  unit_count: "units",
  品牌: "brand",
  brand: "brand",
  姓名: "name",
  联系人: "name",
  name: "name",
  person: "name",
  职位: "title",
  title: "title",
  邮箱: "email",
  email: "email",
  电话: "phone",
  phone: "phone",
  关键词: "keywords",
  keywords: "keywords",
  国家: "country",
  country: "country",
};

export const CSV_TEMPLATE_HEADERS = ["公司", "行业", "城市", "州", "门店数", "品牌", "姓名", "职位", "邮箱", "电话", "关键词", "国家"];

export function templateCsv(): string {
  return toCsv(CSV_TEMPLATE_HEADERS, [
    ["示例请删除", "快餐", "Irvine", "CA", "12", "示例品牌", "示例联系人", "Owner", "sample.template@example.com", "555-010-0199", "franchise", "US"],
  ]);
}

export function headerIndex(headers: string[]): Record<string, number> {
  const index: Record<string, number> = {};
  headers.forEach((header, position) => {
    const key = HEADER_ALIASES[header.trim().toLowerCase()] ?? HEADER_ALIASES[header.trim()];
    if (key && index[key] == null) index[key] = position;
  });
  return index;
}
