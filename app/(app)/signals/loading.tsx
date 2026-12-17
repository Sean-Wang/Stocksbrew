import { PageHeadGhost, SkeletonFrame } from "@/components/oa/kit/skeleton";
import { PanelGhost } from "@/components/markets/open-panel";

/** The page's shape, no tabs: head, then the President's posts (the Reddit table above them has had no scan to show
 * since Reddit closed its feeds in November 2026). */
export default function SignalsLoading() {
  return (
    <SkeletonFrame label="Loading signals">
      <PageHeadGhost lede={0} />
      <PanelGhost rows={8} lines={2} />
    </SkeletonFrame>
  );
}
