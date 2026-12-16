import { PageHeader } from "@/components/PageHeader";
import { SearchStudio } from "@/components/SearchStudio";
import { EMPTY_FILTERS } from "@/lib/filters";
import { canWrite } from "@/lib/labels";
import { listSaved, searchPeople } from "@/lib/search";
import { loadSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SearchPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const [initial, saved] = await Promise.all([
    searchPeople(session.workspace.id, EMPTY_FILTERS, session.workspace.icp),
    listSaved(session.workspace.id),
  ]);
  return (
    <>
      <PageHeader
        kicker="找客户"
        title="先说你要找谁"
        lede="自然语言会转成行业、地区、门店数和职位。没有配置模型时，由规则引擎解析，并在结果上标明。"
      />
      <SearchStudio initial={initial} saved={saved} canWrite={canWrite(session.workspace.role)} />
    </>
  );
}
