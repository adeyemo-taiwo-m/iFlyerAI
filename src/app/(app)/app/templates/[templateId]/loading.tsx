export default function TemplateDetailLoading() {
  return (
    <div
      aria-label="Loading design details"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 pb-16 pt-6 md:px-8 lg:px-10 lg:pt-8"
    >
      {/* Top breadcrumb & actions skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="h-5 w-52 animate-pulse rounded-full bg-surface" />
        <div className="flex items-center gap-2">
          <div className="h-10 w-24 animate-pulse rounded-full bg-surface" />
          <div className="h-10 w-24 animate-pulse rounded-full bg-surface" />
        </div>
      </div>

      {/* Main two-column studio layout skeleton */}
      <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:gap-8 xl:gap-10">
        {/* Left stage */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="rounded-[28px] bg-background p-3 surface-card">
            <div className="flex min-h-[420px] items-center justify-center rounded-[15px] bg-result-canvas p-8 sm:min-h-[520px]">
              <div className="aspect-[4/5] w-full max-w-[380px] animate-pulse rounded-[14px] bg-surface" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 px-2 pb-1">
              <div className="h-9 w-56 animate-pulse rounded-[14px] bg-surface" />
              <div className="h-4 w-44 animate-pulse rounded-full bg-surface" />
            </div>
          </div>
        </div>

        {/* Right inspector */}
        <div className="flex w-full shrink-0 flex-col gap-5 lg:w-[416px] xl:w-[436px]">
          <div className="flex flex-col gap-2.5">
            <div className="h-6 w-28 animate-pulse rounded-full bg-surface" />
            <div className="h-9 w-3/4 animate-pulse rounded-xl bg-surface" />
            <div className="h-4 w-full animate-pulse rounded-full bg-surface" />
          </div>

          <div className="flex flex-col gap-5 rounded-[24px] bg-background p-5 surface-card">
            <div className="flex flex-wrap gap-2.5">
              {Array.from({ length: 4 }, (_, index) => (
                <div
                  key={index}
                  className="h-[68px] basis-[calc(50%-0.3125rem)] animate-pulse rounded-[14px] bg-surface"
                />
              ))}
            </div>
            <div className="h-16 w-full animate-pulse rounded-[16px] bg-surface" />
            <div className="h-14 w-full animate-pulse rounded-full bg-surface" />
          </div>

          <div className="h-44 w-full animate-pulse rounded-[24px] bg-surface" />
        </div>
      </div>
    </div>
  );
}
