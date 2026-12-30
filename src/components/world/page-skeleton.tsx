import { Skeleton } from "@/components/ui/feedback";

export const PageSkeleton = () => (
  <div role="status" aria-label="Loading" className="mx-auto grid max-w-page gap-4 px-4 pt-8 md:px-12"><Skeleton className="h-12 max-w-dialog" /><Skeleton className="h-6 max-w-measure" /><Skeleton className="mt-8 h-list" /></div>
);
