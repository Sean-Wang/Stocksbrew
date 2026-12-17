import Link from "next/link";

import { getBlogCompareLinks, getCompareRelated, type SeoLink } from "@/lib/seo/compare-links";

const CHIP =
  "oa-btn-outline inline-flex h-8 items-center rounded-lg px-3 text-[13.5px] font-medium transition-colors";

function LinkPills({ items }: { items: SeoLink[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className={CHIP}>
          {item.label}
        </Link>
      ))}
    </div>
  );
}

export function CompareRelatedReading({ slug }: { slug: string }) {
  const { blogs, compares } = getCompareRelated(slug);

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-[22px] font-semibold tracking-[-0.03em] text-oa-fg">Related reading</h2>
      <div className="flex flex-col gap-4">
        <div>
          <p className="mb-2 text-[13px] text-oa-muted-fg">Guides</p>
          <LinkPills items={blogs} />
        </div>
        <div>
          <p className="mb-2 text-[13px] text-oa-muted-fg">Comparisons</p>
          <LinkPills items={compares} />
        </div>
        <Link href="/compare" className="w-fit text-[13px] font-medium text-oa-primary underline-offset-4 hover:underline">
          All comparisons ›
        </Link>
      </div>
    </section>
  );
}

export function BlogCompareStrip({ slug }: { slug: string }) {
  const compareLinks = getBlogCompareLinks(slug);
  if (compareLinks.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 border-y border-oa-border py-6">
      <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-oa-fg">Compare stocksbrew</h3>
      <LinkPills items={compareLinks} />
      <Link href="/compare" className="w-fit text-[13px] font-medium text-oa-primary underline-offset-4 hover:underline">
        All comparisons ›
      </Link>
    </section>
  );
}
