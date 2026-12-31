"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";

export function SidebarToggle() {
  const [closed, setClosed] = useState(false);
  const bn = useLanguage().language === "bn";
  const label = closed ? (bn ? "সাইডবার খুলুন" : "Show sidebar") : (bn ? "সাইডবার লুকান" : "Hide sidebar");
  const Icon = closed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={!closed}
      data-sidebar-toggle="" onClick={() => setClosed(!closed)}
      className="hidden lg:grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-emerald-900 hover:bg-emerald-50">
      <Icon size={18} />
    </button>
  );
}
