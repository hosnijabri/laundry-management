import { Porthole } from "@/components/motion/porthole";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown instantly inside the shell while the next screen renders on the server: the drum spins while the page loads. */
export default function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <div className="flex items-center gap-3">
        <Porthole level={0.5} fast className="size-11 shrink-0" />
        <Skeleton className="h-9 w-56 rounded-lg" />
      </div>
      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
