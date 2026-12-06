export default function BrandLoading() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:px-10 lg:pt-12">
      <div className="flex flex-col gap-3">
        <div className="h-10 w-56 animate-pulse rounded-full bg-surface" />
        <div className="h-5 w-full max-w-xl animate-pulse rounded-full bg-surface" />
      </div>
      <div className="flex flex-col gap-6 xl:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="h-72 animate-pulse rounded-[20px] bg-surface" />
          <div className="h-48 animate-pulse rounded-[20px] bg-surface" />
          <div className="h-52 animate-pulse rounded-[20px] bg-surface" />
        </div>
        <div className="h-[600px] w-full animate-pulse rounded-[24px] bg-surface xl:w-[420px]" />
      </div>
    </div>
  );
}
