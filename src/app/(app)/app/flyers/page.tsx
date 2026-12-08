import Link from "next/link";
import { CircleAlert } from "lucide-react";

import { MyFlyers, type MyFlyersInitialFilters } from "@/components/sharpflyer/my-flyers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FORMAT_VALUES, type FlyerFormat } from "@/schemas/format";
import { listUserFlyerLibrary } from "@/server/flyers";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  format?: string | string[];
  sort?: string | string[];
  view?: string | string[];
  page?: string | string[];
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function parseInitialFilters(params: SearchParams): MyFlyersInitialFilters {
  const statusRaw = firstParam(params.status);
  const status =
    statusRaw === "exported" || statusRaw === "drafts" || statusRaw === "all"
      ? statusRaw
      : "all";

  const formatRaw = firstParam(params.format);
  const format = (FORMAT_VALUES as readonly string[]).includes(formatRaw)
    ? (formatRaw as FlyerFormat)
    : "all";

  const sortRaw = firstParam(params.sort);
  const sort =
    sortRaw === "oldest" || sortRaw === "name" || sortRaw === "newest"
      ? sortRaw
      : "newest";

  const viewRaw = firstParam(params.view);
  const view = viewRaw === "cards" || viewRaw === "list" ? viewRaw : "list";

  const pageParsed = Number.parseInt(firstParam(params.page), 10);
  const page = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1;

  return {
    query: firstParam(params.q),
    status,
    format,
    sort,
    view,
    page,
  };
}

export default async function MyFlyersPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const [flyersRes, resolvedParams] = await Promise.all([
    listUserFlyerLibrary(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);

  if (!flyersRes.ok) {
    return (
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-8 md:px-8 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 text-foreground">My flyers</h1>
          <p className="text-body text-muted-foreground">
            Manage, preview, and download your drafts and exported flyers.
          </p>
        </div>
        <Alert variant="danger" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CircleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
            <div>
              <AlertTitle>Couldn&apos;t load your flyers</AlertTitle>
              <AlertDescription>{flyersRes.error.message}</AlertDescription>
            </div>
          </div>
          <Button asChild variant="secondary" size="sm" className="shrink-0 self-start sm:self-center">
            <Link href="/app/flyers">Try again</Link>
          </Button>
        </Alert>
      </div>
    );
  }

  return (
    <MyFlyers
      flyers={flyersRes.value}
      initialFilters={parseInitialFilters(resolvedParams)}
    />
  );
}
