export const STATE_NAMES: { code: string; re: RegExp }[] = [
  { code: "CA", re: /加利福尼亚|加州|california/i },
  { code: "TX", re: /得克萨斯|德克萨斯|德州|得州|texas/i },
  { code: "FL", re: /佛罗里达|佛州|florida/i },
  { code: "NY", re: /纽约州|纽约|new york/i },
  { code: "IL", re: /伊利诺伊|伊利诺斯|illinois/i },
  { code: "GA", re: /乔治亚|佐治亚|georgia/i },
  { code: "AZ", re: /亚利桑那|arizona/i },
  { code: "NV", re: /内华达|nevada/i },
  { code: "WA", re: /华盛顿州|华盛顿|washington/i },
  { code: "CO", re: /科罗拉多|colorado/i },
  { code: "NJ", re: /新泽西|new jersey/i },
  { code: "PA", re: /宾夕法尼亚|宾州|pennsylvania/i },
  { code: "OH", re: /俄亥俄|ohio/i },
  { code: "MI", re: /密歇根|密执安|michigan/i },
  { code: "NC", re: /北卡罗来纳|北卡|north carolina/i },
  { code: "SC", re: /南卡罗来纳|南卡|south carolina/i },
  { code: "TN", re: /田纳西|tennessee/i },
  { code: "MA", re: /马萨诸塞|麻省|massachusetts/i },
  { code: "OR", re: /俄勒冈|oregon/i },
  { code: "UT", re: /犹他|utah/i },
  { code: "MN", re: /明尼苏达|minnesota/i },
  { code: "ID", re: /爱达荷|idaho/i },
  { code: "GA", re: /乔治亚州/ },
];

const STATE_CODES = new Set(STATE_NAMES.map((item) => item.code));

export const CITIES: { name: string; state: string; re: RegExp }[] = [
  { name: "Los Angeles", state: "CA", re: /洛杉矶|los angeles/i },
  { name: "San Diego", state: "CA", re: /圣地亚哥|san diego/i },
  { name: "Irvine", state: "CA", re: /尔湾|欧文|irvine/i },
  { name: "Sacramento", state: "CA", re: /萨克拉门托|sacramento/i },
  { name: "Phoenix", state: "AZ", re: /凤凰城|phoenix/i },
  { name: "Tampa", state: "FL", re: /坦帕|tampa/i },
  { name: "Orlando", state: "FL", re: /奥兰多|orlando/i },
  { name: "Miami", state: "FL", re: /迈阿密|miami/i },
  { name: "Chicago", state: "IL", re: /芝加哥|chicago/i },
  { name: "Atlanta", state: "GA", re: /亚特兰大|atlanta/i },
  { name: "Savannah", state: "GA", re: /萨凡纳|savannah/i },
  { name: "Austin", state: "TX", re: /奥斯汀|austin/i },
  { name: "Dallas", state: "TX", re: /达拉斯|dallas/i },
  { name: "Houston", state: "TX", re: /休斯顿|休斯敦|houston/i },
  { name: "Denver", state: "CO", re: /丹佛|denver/i },
  { name: "Seattle", state: "WA", re: /西雅图|seattle/i },
  { name: "Las Vegas", state: "NV", re: /拉斯维加斯|las vegas/i },
  { name: "Columbus", state: "OH", re: /哥伦布|columbus/i },
  { name: "Albany", state: "NY", re: /奥尔巴尼|albany/i },
  { name: "Charlotte", state: "NC", re: /夏洛特|charlotte/i },
  { name: "Minneapolis", state: "MN", re: /明尼阿波利斯|minneapolis/i },
  { name: "Boise", state: "ID", re: /博伊西|boise/i },
  { name: "New York", state: "NY", re: /纽约市/ },
];

export function matchPlaces(text: string): { states: string[]; cities: string[] } {
  const states = new Set<string>();
  for (const rule of STATE_NAMES) {
    if (rule.re.test(text)) states.add(rule.code);
  }
  for (const token of text.match(/\b[A-Z]{2}\b/g) ?? []) {
    if (STATE_CODES.has(token)) states.add(token);
  }
  const cities: string[] = [];
  for (const city of CITIES) {
    if (city.re.test(text)) {
      cities.push(city.name);
      states.add(city.state);
    }
  }
  return { states: [...states], cities };
}

export function normalizeStateToken(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed || trimmed === "美国" || /^usa$/i.test(trimmed) || /united states/i.test(trimmed)) return null;
  const upper = trimmed.toUpperCase();
  if (STATE_CODES.has(upper) && (trimmed.length === 2)) return upper;
  const places = matchPlaces(trimmed);
  return places.states[0] ?? null;
}

export function normalizeStateList(tokens: string[]): { states: string[]; allUs: boolean; unknown: string[] } {
  const states = new Set<string>();
  const unknown: string[] = [];
  let allUs = false;
  for (const token of tokens) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    if (trimmed === "美国" || /^usa$/i.test(trimmed) || /united states/i.test(trimmed)) {
      allUs = true;
      continue;
    }
    const code = normalizeStateToken(trimmed);
    if (code) states.add(code);
    else unknown.push(trimmed);
  }
  return { states: [...states], allUs, unknown };
}
