export default function MyFlyersLoading() {
  return (
    <div
      aria-label="Loading your flyers"
      className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-5 pb-16 pt-6 md:px-8 lg:px-10 lg:pt-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2.5">
          <div className="h-10 w-44 animate-pulse rounded-xl bg-surface" />
          <div className="h-5 w-72 max-w-full animate-pulse rounded-full bg-surface" />
        </div>
        <div className="h-12 w-44 animate-pulse rounded-full bg-surface" />
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-11 w-64 animate-pulse rounded-full bg-surface" />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="h-11 w-56 animate-pulse rounded-xl bg-surface" />
            <div className="h-11 w-36 animate-pulse rounded-xl bg-surface" />
            <div className="h-11 w-36 animate-pulse rounded-xl bg-surface" />
          </div>
        </div>

        <div className="overflow-hidden rounded-[20px] border border-border bg-background">
          <div className="h-12 border-b border-border bg-surface-sunken" />
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 last:border-b-0"
            >
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="h-[68px] w-[54px] shrink-0 animate-pulse rounded-[10px] bg-surface" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="h-4 w-48 max-w-full animate-pulse rounded-full bg-surface" />
                  <div className="h-3.5 w-32 animate-pulse rounded-full bg-surface" />
                </div>
              </div>
              <div className="hidden h-4 w-24 animate-pulse rounded-full bg-surface sm:block" />
              <div className="hidden h-7 w-24 animate-pulse rounded-full bg-surface md:block" />
              <div className="h-9 w-24 animate-pulse rounded-full bg-surface" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
