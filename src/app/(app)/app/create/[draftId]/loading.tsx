export default function FlyerResultLoading() {
  return (
    <div className="flex min-h-dvh w-full flex-col bg-result-canvas">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border/60 bg-background px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <div className="h-10 w-36 animate-pulse rounded-full bg-surface" />
          <div className="h-5 w-52 animate-pulse rounded-full bg-surface" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-10 w-28 animate-pulse rounded-full bg-surface" />
          <div className="h-10 w-24 animate-pulse rounded-full bg-surface" />
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:flex-row">
        <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 lg:p-10">
          <div className="aspect-[4/5] w-full max-w-[408px] animate-pulse rounded-[22px] bg-surface" />
          <div className="h-16 w-80 animate-pulse rounded-[26px] bg-surface" />
        </div>

        <div className="w-full shrink-0 p-4 sm:p-6 lg:w-[448px] lg:py-6 lg:pr-8 xl:w-[472px]">
          <div className="flex flex-col gap-5 rounded-[28px] bg-background p-6 shadow-1">
            <div className="h-7 w-44 animate-pulse rounded-full bg-surface" />
            <div className="h-11 animate-pulse rounded-[14px] bg-surface" />
            <div className="h-16 animate-pulse rounded-[14px] bg-surface" />
            <div className="h-24 animate-pulse rounded-[14px] bg-surface" />
            <div className="h-12 animate-pulse rounded-[14px] bg-surface" />
            <div className="h-20 animate-pulse rounded-[16px] bg-surface" />
            <div className="h-12 animate-pulse rounded-full bg-surface" />
          </div>
        </div>
      </div>
    </div>
  );
}
