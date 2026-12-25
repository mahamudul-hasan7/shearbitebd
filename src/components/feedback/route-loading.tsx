import { LoadingSpinner } from "@/components/ui/loading-spinner";

export function RouteLoading({ label }: { label: string }) {
  return (
    <main className="min-h-[calc(var(--app-svh)*0.6)] bg-canvas">
      <LoadingSpinner label={label} className="min-h-[calc(var(--app-svh)*0.6)]" />
    </main>
  );
}
