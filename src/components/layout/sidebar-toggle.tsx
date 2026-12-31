"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";

export function SidebarToggle() {
  const [closed, setClosed] = useState(false);
  const bn = useLanguage().language === "bn";
  const key = "sharebite:sidebar-collapsed";
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key) === "true";
      const frame = requestAnimationFrame(() => setClosed(saved));
      return () => cancelAnimationFrame(frame);
    } catch { /* Storage is optional in private browsing. */ }
  }, []);
  function toggle() {
    setClosed(!closed);
    try { localStorage.setItem(key, String(!closed)); } catch { /* Keep local state. */ }
  }
  const label = closed ? (bn ? "সাইডবার খুলুন" : "Show sidebar") : (bn ? "সাইডবার লুকান" : "Hide sidebar");
  const Icon = closed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={!closed}
      data-sidebar-toggle="" onClick={toggle}
      className="hidden lg:grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-emerald-900 hover:bg-emerald-50">
      <Icon size={18} />
    </button>
  );
}
