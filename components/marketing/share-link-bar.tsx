"use client";

import { useState } from "react";

type Props = {
  url: string;
  title: string;
};

const BUTTON =
  "oa-btn-outline inline-flex h-8 items-center rounded-lg px-3 text-[13.5px] font-medium transition-colors";

export function ShareLinkBar({ url, title }: Props) {
  const [copied, setCopied] = useState(false);
  const absolute = url.startsWith("http") ? url : `https://www.stocksbrew.online${url.startsWith("/") ? url : `/${url}`}`;
  const encoded = encodeURIComponent(absolute);
  const text = encodeURIComponent(title);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 border-y border-oa-border py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[13px] text-oa-muted-fg">Share this page</p>
        <p className="oa-mono mt-1 truncate text-[13px] text-oa-fg">{absolute}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={() => void copyLink()} className={BUTTON}>
          {copied ? "Copied" : "Copy link"}
        </button>
        <a
          href={`https://www.reddit.com/submit?url=${encoded}&title=${text}`}
          target="_blank"
          rel="noopener noreferrer"
          className={BUTTON}
        >
          Reddit ↗
        </a>
        <a
          href={`https://twitter.com/intent/tweet?url=${encoded}&text=${text}`}
          target="_blank"
          rel="noopener noreferrer"
          className={BUTTON}
        >
          Post ↗
        </a>
      </div>
    </section>
  );
}
