"use client";

/* eslint-disable @next/next/no-img-element */

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileEdit,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  deleteFlyerAction,
  duplicateFlyerAction,
  getFlyerDownloadUrlAction,
  renameFlyerAction,
  toggleFlyerFavoriteAction,
} from "@/app/actions/flyers";
import { FlyerCard } from "@/components/sharpflyer/flyer-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FORMAT_OPTIONS,
  formatFlyerDate,
  formatFlyerLabel,
} from "@/lib/formats";
import { cn } from "@/lib/utils";
import type { FlyerFormat } from "@/schemas/format";
import type { FlyerLibraryItem } from "@/server/flyers";
import type { FlyerStatus } from "@/types/database";

export type FlyerSort = "newest" | "oldest" | "name";
export type FlyerStatusFilter = "all" | "exported" | "drafts";
export type FlyerFormatFilter = "all" | FlyerFormat;
export type FlyerViewMode = "list" | "cards";

export type MyFlyersInitialFilters = {
  query: string;
  status: FlyerStatusFilter;
  format: FlyerFormatFilter;
  sort: FlyerSort;
  view: FlyerViewMode;
  page: number;
};

const PAGE_SIZE = 12;

const DEFAULT_FILTERS: MyFlyersInitialFilters = {
  query: "",
  status: "all",
  format: "all",
  sort: "newest",
  view: "list",
  page: 1,
};

function getPreviewUrl(flyer: FlyerLibraryItem): string {
  return (
    flyer.previewUrl ??
    `/api/templates/${encodeURIComponent(flyer.template_id)}/preview?format=${encodeURIComponent(flyer.format)}`
  );
}

function getStatusMeta(status: FlyerStatus): {
  label: string;
  className: string;
  icon: typeof Check;
} {
  if (status === "exported") {
    return {
      label: "Exported",
      className: "bg-success-tint text-success-text",
      icon: Check,
    };
  }
  if (status === "rendered") {
    return {
      label: "Preview ready",
      className: "bg-brand-tint text-brand-text",
      icon: Clock,
    };
  }
  return {
    label: "Draft",
    className: "bg-surface text-muted-foreground",
    icon: FileEdit,
  };
}

function StatusBadge({
  status,
  compact = false,
}: {
  status: FlyerStatus;
  compact?: boolean;
}) {
  const meta = getStatusMeta(status);
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full font-semibold whitespace-nowrap",
        compact ? "px-2.5 py-1 text-micro" : "px-3 py-1.5 text-caption",
        meta.className,
      )}
    >
      <Icon className={compact ? "size-3" : "size-3.5"} strokeWidth={2.25} />
      <span>{meta.label}</span>
    </span>
  );
}

function triggerFileDownload(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function MyFlyers({
  flyers: initialFlyers,
  initialFilters = DEFAULT_FILTERS,
}: {
  flyers: FlyerLibraryItem[];
  initialFilters?: MyFlyersInitialFilters;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "/app/flyers";

  const [optimisticRenames, setOptimisticRenames] = React.useState<
    Record<string, { title: string; updated_at: string }>
  >({});
  const [optimisticDeletedIds, setOptimisticDeletedIds] = React.useState<string[]>([]);
  const [optimisticFavorites, setOptimisticFavorites] = React.useState<Record<string, boolean>>({});

  const flyers = React.useMemo(
    () =>
      initialFlyers
        .filter((item) => !optimisticDeletedIds.includes(item.id))
        .map((item) => {
          const renamed = optimisticRenames[item.id];
          const isFavorite =
            optimisticFavorites[item.id] !== undefined
              ? optimisticFavorites[item.id]!
              : item.isFavorite;
          return renamed
            ? { ...item, title: renamed.title, updated_at: renamed.updated_at, isFavorite }
            : { ...item, isFavorite };
        }),
    [initialFlyers, optimisticDeletedIds, optimisticFavorites, optimisticRenames],
  );

  const [query, setQuery] = React.useState(initialFilters.query);
  const [statusFilter, setStatusFilter] = React.useState<FlyerStatusFilter>(
    initialFilters.status,
  );
  const [formatFilter, setFormatFilter] = React.useState<FlyerFormatFilter>(
    initialFilters.format,
  );
  const [sort, setSort] = React.useState<FlyerSort>(initialFilters.sort);
  const [viewMode, setViewMode] = React.useState<FlyerViewMode>(initialFilters.view);
  const [page, setPage] = React.useState<number>(initialFilters.page);

  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [previewFlyer, setPreviewFlyer] = React.useState<FlyerLibraryItem | null>(
    null,
  );
  const [renameTarget, setRenameTarget] = React.useState<FlyerLibraryItem | null>(
    null,
  );
  const [renameValue, setRenameValue] = React.useState("");
  const [renameError, setRenameError] = React.useState<string | null>(null);
  const [renameSubmitting, setRenameSubmitting] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<FlyerLibraryItem | null>(
    null,
  );
  const [deleteSubmitting, setDeleteSubmitting] = React.useState(false);

  const counts = React.useMemo(() => {
    let exported = 0;
    let drafts = 0;
    for (const flyer of flyers) {
      if (flyer.status === "exported") exported += 1;
      else drafts += 1;
    }
    return { all: flyers.length, exported, drafts };
  }, [flyers]);

  const filteredFlyers = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const matched = flyers.filter((flyer) => {
      if (statusFilter === "exported" && flyer.status !== "exported") return false;
      if (statusFilter === "drafts" && flyer.status === "exported") return false;
      if (formatFilter !== "all" && flyer.format !== formatFilter) return false;

      if (!normalizedQuery) return true;
      const formatText = formatFlyerLabel(flyer.format).toLowerCase();
      return (
        flyer.title.toLowerCase().includes(normalizedQuery) ||
        flyer.headline.toLowerCase().includes(normalizedQuery) ||
        flyer.businessName.toLowerCase().includes(normalizedQuery) ||
        formatText.includes(normalizedQuery)
      );
    });

    return [...matched].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      const aTime = new Date(a.updated_at).getTime();
      const bTime = new Date(b.updated_at).getTime();
      return sort === "newest" ? bTime - aTime : aTime - bTime;
    });
  }, [flyers, query, statusFilter, formatFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredFlyers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedFlyers = React.useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredFlyers.slice(start, start + PAGE_SIZE);
  }, [filteredFlyers, safePage]);

  // Sync filter/sort/view/page state to URL so Back navigation and refresh preserve state.
  const isFirstUrlSync = React.useRef(true);
  React.useEffect(() => {
    if (isFirstUrlSync.current) {
      isFirstUrlSync.current = false;
      return;
    }

    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (formatFilter !== "all") params.set("format", formatFilter);
    if (sort !== "newest") params.set("sort", sort);
    if (viewMode !== "list") params.set("view", viewMode);
    if (safePage > 1) params.set("page", String(safePage));

    const nextQuery = params.toString();
    const nextUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
    router.replace(nextUrl, { scroll: false });
  }, [query, statusFilter, formatFilter, sort, viewMode, safePage, pathname, router]);

  const hasActiveFilters =
    query.trim().length > 0 || statusFilter !== "all" || formatFilter !== "all";

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setFormatFilter("all");
    setPage(1);
  }

  async function handleToggleFavorite(flyer: FlyerLibraryItem) {
    const next = !flyer.isFavorite;
    setOptimisticFavorites((prev) => ({ ...prev, [flyer.id]: next }));
    try {
      const result = await toggleFlyerFavoriteAction(flyer.id, next);
      if (!result.ok) {
        setOptimisticFavorites((prev) => ({ ...prev, [flyer.id]: !next }));
        toast.error(result.error.message);
        return;
      }
      toast.success(next ? `Saved "${flyer.title}" to favorites` : `Removed "${flyer.title}" from favorites`);
    } catch {
      setOptimisticFavorites((prev) => ({ ...prev, [flyer.id]: !next }));
      toast.error("Could not update favorites. Please try again.");
    }
  }

  async function handleDownload(flyer: FlyerLibraryItem) {
    if (!flyer.hasExport || downloadingId === flyer.id) return;
    setDownloadingId(flyer.id);
    try {
      const result = await getFlyerDownloadUrlAction(flyer.id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      triggerFileDownload(result.value.downloadUrl, result.value.filename);
      toast.success(`Downloading ${result.value.filename}`);
    } catch {
      toast.error("Could not start download. Please try again.");
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDuplicate(flyer: FlyerLibraryItem) {
    if (busyId) return;
    setBusyId(flyer.id);
    try {
      const result = await duplicateFlyerAction(flyer.id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Duplicated "${flyer.title}"`);
      router.push(`/app/create/${result.value.draftId}`);
    } catch {
      toast.error("Could not duplicate flyer. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleShare(flyer: FlyerLibraryItem) {
    const editorUrl = `${window.location.origin}/app/create/${flyer.id}`;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: flyer.title,
          url: editorUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(editorUrl);
        toast.success("Link copied to clipboard");
        return;
      }
      toast.error("Sharing is not supported in this browser.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Could not share flyer link.");
    }
  }

  function openRenameDialog(flyer: FlyerLibraryItem) {
    setRenameTarget(flyer);
    setRenameValue(flyer.title);
    setRenameError(null);
  }

  async function handleRenameSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renameTarget || renameSubmitting) return;

    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError("Enter a flyer name.");
      return;
    }
    if (trimmed.length > 120) {
      setRenameError("Keep the flyer name within 120 characters.");
      return;
    }
    if (trimmed === renameTarget.title) {
      setRenameTarget(null);
      return;
    }

    const targetId = renameTarget.id;
    const nowIso = new Date().toISOString();

    setRenameSubmitting(true);
    setRenameError(null);
    setOptimisticRenames((prev) => ({
      ...prev,
      [targetId]: { title: trimmed, updated_at: nowIso },
    }));
    if (previewFlyer?.id === targetId) {
      setPreviewFlyer((prev) =>
        prev ? { ...prev, title: trimmed, updated_at: nowIso } : null,
      );
    }

    try {
      const result = await renameFlyerAction(targetId, trimmed);
      if (!result.ok) {
        setOptimisticRenames((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        setRenameError(result.error.message);
        return;
      }
      toast.success("Flyer renamed");
      setRenameTarget(null);
      router.refresh();
    } catch {
      setOptimisticRenames((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setRenameError("Could not rename flyer. Please try again.");
    } finally {
      setRenameSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget || deleteSubmitting) return;

    const target = deleteTarget;

    setDeleteSubmitting(true);
    setOptimisticDeletedIds((prev) =>
      prev.includes(target.id) ? prev : [...prev, target.id],
    );
    if (previewFlyer?.id === target.id) {
      setPreviewFlyer(null);
    }

    try {
      const result = await deleteFlyerAction(target.id);
      if (!result.ok) {
        setOptimisticDeletedIds((prev) => prev.filter((id) => id !== target.id));
        toast.error(result.error.message);
        return;
      }
      toast.success(`Deleted "${target.title}"`);
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setOptimisticDeletedIds((prev) => prev.filter((id) => id !== target.id));
      toast.error("Could not delete flyer. Please try again.");
    } finally {
      setDeleteSubmitting(false);
    }
  }

  function renderOverflowMenuItems(flyer: FlyerLibraryItem) {
    const editorHref = `/app/create/${flyer.id}`;
    return (
      <>
        <DropdownMenuItem
          onSelect={() => setPreviewFlyer(flyer)}
          className="flex items-center gap-2 text-small"
        >
          <Eye className="size-4" strokeWidth={1.75} />
          <span>Quick preview</span>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={editorHref} className="flex items-center gap-2 text-small">
            <ExternalLink className="size-4" strokeWidth={1.75} />
            <span>Open in editor</span>
          </Link>
        </DropdownMenuItem>
        {flyer.hasExport && (
          <DropdownMenuItem
            onSelect={() => void handleDownload(flyer)}
            disabled={downloadingId === flyer.id}
            className="flex items-center gap-2 text-small"
          >
            <Download className="size-4" strokeWidth={1.75} />
            <span>
              Download{flyer.latestExportExt ? ` (.${flyer.latestExportExt})` : ""}
            </span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => openRenameDialog(flyer)}
          className="flex items-center gap-2 text-small"
        >
          <Pencil className="size-4" strokeWidth={1.75} />
          <span>Rename</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void handleDuplicate(flyer)}
          disabled={busyId === flyer.id}
          className="flex items-center gap-2 text-small"
        >
          <Copy className="size-4" strokeWidth={1.75} />
          <span>Duplicate</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void handleShare(flyer)}
          className="flex items-center gap-2 text-small"
        >
          <Share2 className="size-4" strokeWidth={1.75} />
          <span>Copy link</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => setDeleteTarget(flyer)}
          className="flex items-center gap-2 text-small text-danger-text focus:bg-danger-tint focus:text-danger-text"
        >
          <Trash2 className="size-4" strokeWidth={1.75} />
          <span>Delete flyer</span>
        </DropdownMenuItem>
      </>
    );
  }

  const statusTabs: Array<{
    id: FlyerStatusFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "exported", label: "Exported", count: counts.exported },
    { id: "drafts", label: "Drafts", count: counts.drafts },
  ];

  return (
    <TooltipProvider>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-5 pb-16 pt-6 md:px-8 lg:px-10 lg:pt-8">
      {/* Page Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h1 text-foreground">My flyers</h1>
          <p className="text-body text-muted-foreground">
            Manage, preview, and download your drafts and exported flyers.
          </p>
        </div>
        <Button asChild variant="brand" size="lg" className="shrink-0 self-start">
          <Link href="/app/create">
            <Plus className="size-5" strokeWidth={1.75} />
            Create new flyer
          </Link>
        </Button>
      </div>

      {/* Filters & Controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Status Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter flyers by status"
            className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1"
          >
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-callout transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-background font-semibold text-foreground shadow-1"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-micro tabular-nums",
                      active
                        ? "bg-brand-tint text-brand-text"
                        : "bg-surface-2 text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search, Format Filter, Sort, View Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="group relative min-w-[200px] flex-1 sm:w-[240px] sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-brand"
                strokeWidth={1.75}
              />
              <Input
                type="search"
                aria-label="Search flyers"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search flyers..."
                className="h-11 rounded-[14px] pl-10 pr-9 text-small [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" strokeWidth={1.75} />
                </button>
              )}
            </div>

            <Select
              value={formatFilter}
              onValueChange={(value) => {
                setFormatFilter(value as FlyerFormatFilter);
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label="Filter by format"
                className="h-11 w-[148px] rounded-[14px] text-small"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All formats</SelectItem>
                {FORMAT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label} · {option.shortLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(value) => {
                setSort(value as FlyerSort);
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label="Sort flyers"
                className="h-11 w-[148px] rounded-[14px] text-small"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
              </SelectContent>
            </Select>

            <div
              role="group"
              aria-label="Layout view"
              className="inline-flex h-11 items-center gap-1 rounded-[14px] border border-border bg-surface p-1"
            >
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex size-9 items-center justify-center rounded-[10px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  viewMode === "list"
                    ? "bg-background text-foreground shadow-1"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <List className="size-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="Cards view"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={cn(
                  "inline-flex size-9 items-center justify-center rounded-[10px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  viewMode === "cards"
                    ? "bg-background text-foreground shadow-1"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LayoutGrid className="size-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>

        {/* Live Result Summary */}
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground"
        >
          <span>
            {filteredFlyers.length === 0
              ? "No flyers to show"
              : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredFlyers.length)} of ${filteredFlyers.length} ${filteredFlyers.length === 1 ? "flyer" : "flyers"}`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md px-1.5 py-0.5 text-caption font-medium text-brand-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {paginatedFlyers.length > 0 ? (
        viewMode === "list" ? (
          <div className="overflow-hidden rounded-[20px] border border-border bg-background">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-sunken hover:bg-surface-sunken">
                  <TableHead className="px-5 py-3.5 text-label text-muted-foreground">
                    Flyer
                  </TableHead>
                  <TableHead className="hidden w-[150px] px-4 py-3.5 text-label text-muted-foreground sm:table-cell">
                    Format
                  </TableHead>
                  <TableHead className="hidden w-[150px] px-4 py-3.5 text-label text-muted-foreground md:table-cell">
                    Status
                  </TableHead>
                  <TableHead className="hidden w-[140px] px-4 py-3.5 text-label text-muted-foreground lg:table-cell">
                    Updated
                  </TableHead>
                  <TableHead className="px-5 py-3.5 text-right text-label text-muted-foreground">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedFlyers.map((flyer) => {
                  const previewSrc = getPreviewUrl(flyer);
                  const editorHref = `/app/create/${flyer.id}`;
                  const isDownloading = downloadingId === flyer.id;
                  const isBusy = busyId === flyer.id;

                  return (
                    <TableRow
                      key={flyer.id}
                      className="border-border hover:bg-surface-sunken/70"
                    >
                      <TableCell className="px-5 py-3.5">
                        <div className="flex min-w-0 items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => setPreviewFlyer(flyer)}
                            aria-label={`Quick preview ${flyer.title}`}
                            className="group relative h-[64px] w-[52px] shrink-0 overflow-hidden rounded-[10px] bg-surface outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <img
                              src={previewSrc}
                              alt={`${flyer.title} preview`}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover content-image-edge transition-transform duration-200 group-hover:scale-[1.04]"
                            />
                          </button>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <Link
                              href={editorHref}
                              className="truncate text-body-strong text-foreground outline-none transition-colors hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {flyer.title}
                            </Link>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted-foreground">
                              <span className="sm:hidden">
                                {formatFlyerLabel(flyer.format)}
                              </span>
                              <span className="md:hidden">
                                <StatusBadge status={flyer.status} compact />
                              </span>
                              <span className="lg:hidden">
                                {formatFlyerDate(flyer.updated_at)}
                              </span>
                              {flyer.businessName && (
                                <span className="hidden truncate lg:inline">
                                  {flyer.businessName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="hidden px-4 py-3.5 text-small text-muted-foreground sm:table-cell">
                        {formatFlyerLabel(flyer.format)}
                      </TableCell>

                      <TableCell className="hidden px-4 py-3.5 md:table-cell">
                        <StatusBadge status={flyer.status} />
                      </TableCell>

                      <TableCell className="hidden px-4 py-3.5 text-small tabular-nums text-muted-foreground lg:table-cell">
                        {formatFlyerDate(flyer.updated_at)}
                      </TableCell>

                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-pressed={flyer.isFavorite}
                                onClick={() => void handleToggleFavorite(flyer)}
                                aria-label={
                                  flyer.isFavorite
                                    ? `Remove ${flyer.title} from favorites`
                                    : `Save ${flyer.title} to favorites`
                                }
                                className="hidden sm:inline-flex"
                              >
                                <Heart
                                  className={cn(
                                    "size-4",
                                    flyer.isFavorite && "fill-current text-danger-text",
                                  )}
                                  strokeWidth={1.75}
                                />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {flyer.isFavorite ? "Remove from favorites" : "Save to favorites"}
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setPreviewFlyer(flyer)}
                                aria-label={`Preview ${flyer.title}`}
                                className="hidden sm:inline-flex"
                              >
                                <Eye className="size-4" strokeWidth={1.75} />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Preview</TooltipContent>
                          </Tooltip>

                          {flyer.hasExport ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon-sm"
                                  disabled={isDownloading}
                                  onClick={() => void handleDownload(flyer)}
                                  aria-label={`Download ${flyer.title}`}
                                  className="min-h-10 sm:min-h-9"
                                >
                                  {isDownloading ? (
                                    <Loader2
                                      className="size-4 animate-spin"
                                      strokeWidth={1.75}
                                    />
                                  ) : (
                                    <Download className="size-4" strokeWidth={1.75} />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Download</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  asChild
                                  variant="secondary"
                                  size="icon-sm"
                                  className="min-h-10 sm:min-h-9"
                                  aria-label={`Continue editing ${flyer.title}`}
                                >
                                  <Link href={editorHref}>
                                    <ExternalLink className="size-4" strokeWidth={1.75} />
                                  </Link>
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Continue editing</TooltipContent>
                            </Tooltip>
                          )}

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-label={`More actions for ${flyer.title}`}
                                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 sm:size-9"
                              >
                                {isBusy ? (
                                  <Loader2
                                    className="size-4 animate-spin"
                                    strokeWidth={1.75}
                                  />
                                ) : (
                                  <MoreHorizontal
                                    className="size-4"
                                    strokeWidth={1.75}
                                  />
                                )}
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {renderOverflowMenuItems(flyer)}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-5 gap-y-7">
            {paginatedFlyers.map((flyer) => {
              const previewSrc = getPreviewUrl(flyer);
              const editorHref = `/app/create/${flyer.id}`;
              const isDownloading = downloadingId === flyer.id;
              const isBusy = busyId === flyer.id;

              return (
                <FlyerCard
                  key={flyer.id}
                  title={flyer.title}
                  category={`${formatFlyerLabel(flyer.format)} · ${formatFlyerDate(flyer.updated_at)}`}
                  href={editorHref}
                  imageSrc={previewSrc}
                  imageAlt={`${flyer.title} flyer preview`}
                  useNativeImg
                  menuTriggerBusy={isBusy || isDownloading}
                  className="basis-full sm:basis-[calc(50%-0.625rem)] md:basis-[calc(33.3333%-0.8334rem)] lg:basis-[calc(25%-0.9375rem)]"
                  overlay={
                    <>
                      <div className="pointer-events-none absolute left-3 top-3 z-[2]">
                        <StatusBadge status={flyer.status} compact />
                      </div>
                      <div className="absolute right-3 top-3 z-[2] flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-pressed={flyer.isFavorite}
                          aria-label={
                            flyer.isFavorite
                              ? `Remove ${flyer.title} from favorites`
                              : `Save ${flyer.title} to favorites`
                          }
                          onClick={() => void handleToggleFavorite(flyer)}
                          className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-1 transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Heart
                            className={cn(
                              "size-4",
                              flyer.isFavorite && "fill-current text-danger-text",
                            )}
                            strokeWidth={1.75}
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={`Quick preview ${flyer.title}`}
                          onClick={() => setPreviewFlyer(flyer)}
                          className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-1 transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Eye className="size-4" strokeWidth={1.75} />
                        </button>
                        {flyer.hasExport && (
                          <button
                            type="button"
                            aria-label={`Download ${flyer.title}`}
                            disabled={isDownloading}
                            onClick={() => void handleDownload(flyer)}
                            className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-1 transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          >
                            {isDownloading ? (
                              <Loader2
                                className="size-4 animate-spin"
                                strokeWidth={1.75}
                              />
                            ) : (
                              <Download className="size-4" strokeWidth={1.75} />
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  }
                  menuContent={renderOverflowMenuItems(flyer)}
                />
              );
            })}
          </div>
        )
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[20px] border border-border bg-surface-sunken px-6 py-16 text-center">
          <h2 className="text-h3 text-foreground">
            {flyers.length === 0
              ? "No flyers yet"
              : statusFilter === "exported" && counts.exported === 0 && counts.drafts > 0
                ? "No exported flyers yet"
                : statusFilter === "drafts" && counts.drafts === 0 && counts.exported > 0
                  ? "No drafts in progress"
                  : "No flyers match your filters"}
          </h2>
          <p className="max-w-md text-small text-muted-foreground">
            {flyers.length === 0
              ? "Start from a template or create a custom flyer for your next promotion."
              : statusFilter === "exported" && counts.exported === 0 && counts.drafts > 0
                ? `You have ${counts.drafts} ${counts.drafts === 1 ? "draft" : "drafts"} ready to finish and export.`
                : statusFilter === "drafts" && counts.drafts === 0 && counts.exported > 0
                  ? "All of your flyers have been exported. Start a new one whenever you're ready."
                  : "Try adjusting your search term, status tab, or format filter."}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            {flyers.length === 0 ? (
              <Button asChild variant="brand">
                <Link href="/app/create">
                  <Plus className="size-4" strokeWidth={1.75} />
                  Create a flyer
                </Link>
              </Button>
            ) : statusFilter === "exported" && counts.exported === 0 && counts.drafts > 0 ? (
              <>
                <Button
                  type="button"
                  variant="brand"
                  onClick={() => {
                    setStatusFilter("drafts");
                    setPage(1);
                  }}
                >
                  View drafts ({counts.drafts})
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/app/create">Create new flyer</Link>
                </Button>
              </>
            ) : (
              <Button type="button" variant="secondary" onClick={resetFilters}>
                Reset filters
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <nav
          aria-label="Flyers pagination"
          className="flex items-center justify-between gap-4 border-t border-border pt-4"
        >
          <span className="text-caption tabular-nums text-muted-foreground">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage(Math.max(1, safePage - 1))}
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} />
              Previous
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
            >
              Next
              <ChevronRight className="size-4" strokeWidth={1.75} />
            </Button>
          </div>
        </nav>
      )}

      {/* Quick Preview Lightbox Dialog */}
      <Dialog
        open={Boolean(previewFlyer)}
        onOpenChange={(open) => {
          if (!open) setPreviewFlyer(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[680px] overflow-y-auto overscroll-contain">
          {previewFlyer && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">{previewFlyer.title}</DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-2.5 pt-1">
                  <StatusBadge status={previewFlyer.status} compact />
                  <span>{formatFlyerLabel(previewFlyer.format)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatFlyerDate(previewFlyer.updated_at)}</span>
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 flex items-center justify-center overflow-hidden rounded-[16px] bg-surface p-3">
                <img
                  src={getPreviewUrl(previewFlyer)}
                  alt={`${previewFlyer.title} full preview`}
                  className="max-h-[55dvh] w-auto rounded-[10px] object-contain content-image-edge"
                />
              </div>

              <DialogFooter className="sm:justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={() => openRenameDialog(previewFlyer)}
                >
                  <Pencil className="size-4" strokeWidth={1.75} />
                  Rename
                </Button>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button asChild variant="secondary" size="md">
                    <Link href={`/app/create/${previewFlyer.id}`}>
                      <ExternalLink className="size-4" strokeWidth={1.75} />
                      Open in editor
                    </Link>
                  </Button>
                  {previewFlyer.hasExport && (
                    <Button
                      type="button"
                      variant="brand"
                      size="md"
                      disabled={downloadingId === previewFlyer.id}
                      onClick={() => void handleDownload(previewFlyer)}
                    >
                      {downloadingId === previewFlyer.id ? (
                        <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Download className="size-4" strokeWidth={1.75} />
                      )}
                      Download
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open && !renameSubmitting) {
            setRenameTarget(null);
            setRenameError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Rename flyer</DialogTitle>
            <DialogDescription>
              Give this flyer a clear name so it&apos;s easy to find later.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleRenameSubmit(event)} className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="rename-flyer-input">Flyer name</Label>
              <Input
                id="rename-flyer-input"
                value={renameValue}
                maxLength={120}
                autoFocus
                disabled={renameSubmitting}
                onChange={(event) => {
                  setRenameValue(event.target.value);
                  if (renameError) setRenameError(null);
                }}
              />
              {renameError && (
                <p role="alert" className="text-caption text-danger-text">
                  {renameError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={renameSubmitting}
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="brand" disabled={renameSubmitting}>
                {renameSubmitting && (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                )}
                Save name
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteSubmitting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Delete flyer?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `This permanently deletes "${deleteTarget.title}" and all of its exported files. This cannot be undone.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={deleteSubmitting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteSubmitting}
              onClick={() => void handleDeleteConfirm()}
            >
              {deleteSubmitting && (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
              )}
              Delete flyer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </TooltipProvider>
  );
}
