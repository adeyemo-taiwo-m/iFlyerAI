import { TemplateGallerySkeleton } from "@/components/sharpflyer/templates-gallery";

export default function TemplatesLoading() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 pb-16 pt-7 md:px-8 lg:px-10 lg:pt-8">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-9 w-44 animate-pulse rounded-full bg-surface" />
          <div className="h-4 w-72 animate-pulse rounded-full bg-surface" />
        </div>
        <div className="h-11 w-full animate-pulse rounded-[14px] bg-surface md:w-[348px]" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-10 w-24 animate-pulse rounded-full bg-surface" />
          ))}
        </div>
        <div className="flex gap-2.5">
          <div className="h-10 w-28 animate-pulse rounded-full bg-surface" />
          <div className="h-10 w-36 animate-pulse rounded-full bg-surface" />
        </div>
      </div>
      <div className="h-4 w-40 animate-pulse rounded-full bg-surface" />
      <TemplateGallerySkeleton />
    </div>
  );
}
