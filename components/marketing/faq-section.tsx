export type FaqItem = { question: string; answer: string };

export function FaqSection({ faqs, title = "Common questions" }: { faqs: FaqItem[]; title?: string }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-[26px] font-semibold leading-8 tracking-[-0.035em] text-oa-fg">{title}</h2>
      <div className="flex max-w-[720px] flex-col border-y border-oa-border">
        {faqs.map((faq) => (
          <details key={faq.question} className="group border-b border-oa-border py-4 last:border-b-0">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded text-[16px] font-medium leading-6 text-oa-fg outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] [&::-webkit-details-marker]:hidden">
              {faq.question}
              <span className="shrink-0 text-lg font-normal text-oa-muted-fg transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="pt-3 text-[15px] leading-6 text-oa-muted-fg">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
