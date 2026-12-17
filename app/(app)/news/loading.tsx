import { ChipRowGhost, PageHeadGhost, SkeletonFrame } from "@/components/oa/kit/skeleton";
import { PanelGhost } from "@/components/markets/open-panel";

/** The wire's shape: title row with the search, the most talked about stocks, then the chips and each company's news. */
export default function NewsLoading() {
  return (
    <SkeletonFrame label="Loading the wire">
      <PageHeadGhost lede={0} />
      <PanelGhost rows={6} lines={2} className="mb-8" />
      <ChipRowGhost count={7} className="mb-5 !flex-nowrap overflow-hidden px-2 sm:px-0" />
      <PanelGhost rows={6} lines={2} />
    </SkeletonFrame>
  );
}
