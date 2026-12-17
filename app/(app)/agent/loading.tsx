import { PageHeadGhost, SkeletonFrame } from "@/components/oa/kit/skeleton";
import { ThreadSkeleton } from "@/components/thread/thread-skeleton";

export default function Loading() {
  return (
    <SkeletonFrame label="Loading your agent" className="!max-w-[68rem]">
      <PageHeadGhost lede={0} />
      <ThreadSkeleton />
    </SkeletonFrame>
  );
}
