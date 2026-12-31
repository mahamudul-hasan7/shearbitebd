"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";

type Hit = {id:string; title:string; href:string};

export function RescueLinks({ query, close }: {query?:string; close?:()=>void}) {
  const report = query === undefined;
  const bn = useLanguage().language === "bn";
  const [hits, setHits] = useState<Hit[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/rescue-search?" + (report ? "report=1" : "q=" + encodeURIComponent(query)), { signal: abort.signal });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!abort.signal.aborted) setHits(data);
      } catch { if (!abort.signal.aborted) setFailed(true); }
    }, report ? 0 : 280);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [query, report]);
  if (failed) return <p role="status">{bn ? "রেসকিউ খোঁজা যায়নি" : "Rescue search unavailable"}</p>;
  if (!hits) return <p role="status" className="px-3 text-xs">{bn ? "খোঁজা হচ্ছে…" : "Searching…"}</p>;
  if (!hits.length) return report ? null : <p className="px-3 text-xs">{bn ? "কোনো রেসকিউ মেলেনি" : "No matching rescues"}</p>;
  return <div className="grid min-w-0 gap-1">
    <b className="px-3 py-2 text-xs">{report ? (bn ? "সাম্প্রতিক রেসকিউতে সমস্যা জানান" : "Report a recent rescue") : (bn ? "আমার রেসকিউ" : "My rescues")}</b>
    {hits.map(hit => <Link key={hit.id} href={hit.href} onClick={close} className="rounded-xl bg-emerald-50/80 p-3 text-sm wrap-anywhere hover:bg-emerald-100">
      {hit.title} <small className="block">#{hit.id.slice(-8).toUpperCase()}</small>
    </Link>)}
  </div>;
}
