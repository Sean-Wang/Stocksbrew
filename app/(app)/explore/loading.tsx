import { MarketsGhost } from "@/app/(app)/explore/ghosts";
import { PageHeadGhost, SkeletonFrame } from "@/components/oa/kit/skeleton";

/** Market today's shape while it loads: the title, then the strip and the market sections. */
export default function ExploreLoading() {
  return (
    <SkeletonFrame label="Loading today's market">
      <PageHeadGhost lede={0} />
      <MarketsGhost />
    </SkeletonFrame>
  );
}
