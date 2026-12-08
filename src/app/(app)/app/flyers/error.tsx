"use client";

import * as React from "react";
import { CircleAlert, RotateCcw } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function MyFlyersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-8 md:px-8 lg:px-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">My flyers</h1>
        <p className="text-body text-muted-foreground">
          Manage, preview, and download your drafts and exported flyers.
        </p>
      </div>

      <Alert variant="danger" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <CircleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          <div>
            <AlertTitle>Something went wrong loading your flyers</AlertTitle>
            <AlertDescription>
              {error.message || "An unexpected error occurred. Please try again."}
            </AlertDescription>
          </div>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={reset} className="shrink-0 self-start sm:self-center">
          <RotateCcw className="size-4" strokeWidth={1.75} />
          Try again
        </Button>
      </Alert>
    </div>
  );
}
