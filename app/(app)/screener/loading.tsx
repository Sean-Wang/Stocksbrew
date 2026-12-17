import { ChipRowGhost, PageHeadGhost, SkeletonFrame } from "@/components/oa/kit/skeleton";
import { PanelGhost } from "@/components/markets/open-panel";

/** The screener's shape: title row, the toolbar's two rows, then the results. */
export default function Loading() {
  return (
    <SkeletonFrame label="Loading the screener">
      <PageHeadGhost lede={0} meta />
      <ChipRowGhost count={6} className="mb-2 !flex-nowrap overflow-hidden px-2 sm:px-0" />
      <ChipRowGhost count={5} className="mb-3 !flex-nowrap overflow-hidden px-2 sm:px-0" />
      <PanelGhost rows={12} />
    </SkeletonFrame>
  );
}
