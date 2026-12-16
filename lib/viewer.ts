export type Viewer = {
  sub: string;
  kind: "person" | "key";
  name: string;
  email: string;
  simulated: boolean;
  stage: "production" | "preview";
  appVisibility: "private" | "team" | "public";
  teamId?: number;
  teamRole?: string;
};

export function toViewer(value: unknown): Viewer | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.verified !== true) return null;
  if (record.kind !== "person" && record.kind !== "key") return null;
  if (typeof record.sub !== "string" || record.sub === "") return null;
  const appVisibility =
    record.appVisibility === "team" || record.appVisibility === "public" || record.appVisibility === "private"
      ? record.appVisibility
      : "private";
  return {
    sub: record.sub,
    kind: record.kind,
    name: typeof record.name === "string" ? record.name : "",
    email: typeof record.email === "string" ? record.email : "",
    simulated: record.simulated === true,
    stage: record.stage === "preview" ? "preview" : "production",
    appVisibility,
    teamId: typeof record.teamId === "number" ? record.teamId : undefined,
    teamRole: typeof record.teamRole === "string" ? record.teamRole : undefined,
  };
}

/** Preview and production stay in different workspaces, even on one database. */
export function scopeKey(viewer: Viewer): string {
  const stage = viewer.stage === "preview" ? "preview" : "production";
  const who =
    viewer.appVisibility === "team" && typeof viewer.teamId === "number"
      ? `team:${viewer.teamId}`
      : `user:${viewer.sub}`;
  return `${stage}:${who}`;
}
