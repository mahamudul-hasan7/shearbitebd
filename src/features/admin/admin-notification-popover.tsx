"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { ArrowRight, Bell, CheckCheck, CircleAlert, MessagesSquare, RefreshCw, ShieldCheck, X } from "lucide-react";
import { anchorMenu } from "@/components/motion/menu-origin";
import { LiveIcon } from "@/components/motion/live-icon";
import { NotificationEmpty, NotificationItem } from "@/components/notifications/notification-item";
import { useNotificationActions } from "@/components/notifications/use-notification-actions";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useNotificationFeed } from "@/lib/notifications/use-notification-feed";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import styles from "@/components/notifications/notifications.module.css";
import s from "./admin.module.css";

export type AdminQueueCounts = {
  accounts: number;
  reports: number;
  support: number;
};

const setPageOverflow = (value: string) => {
  document.documentElement.style.overflow = value;
};

export function AdminNotificationPopover({
  counts,
  onRefresh,
}: {
  counts?: AdminQueueCounts;
  onRefresh: () => void;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const router = useRouter();
  const feed = useNotificationFeed();
  const actions = useNotificationActions();
  const [state, setState] = useState<"closed" | "open" | "closing">("closed");
  const mounted = state !== "closed";
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLButtonElement>(null);
  const motions = useRef<Animation[]>([]);
  const closing = useRef(false);

  const unreadDb = feed.notifications.filter((item) => !item.read).length;
  const items = [...feed.notifications]
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .slice(0, 6);

  const queues = [
    {
      key: "accounts",
      label: "Verification",
      count: counts?.accounts ?? 0,
      href: ROUTES.admin.verifications,
      icon: ShieldCheck,
    },
    {
      key: "reports",
      label: "Reports",
      count: counts?.reports ?? 0,
      href: ROUTES.admin.reports,
      icon: CircleAlert,
    },
    {
      key: "support",
      label: "Support inbox",
      count: counts?.support ?? 0,
      href: `${ROUTES.admin.reports}?tab=support`,
      icon: MessagesSquare,
    },
  ].filter((q) => q.count > 0);

  const queueTotal = queues.reduce((sum, q) => sum + q.count, 0);
  const totalBadge = queueTotal + unreadDb;

  async function close() {
    const current = dialog.current;
    if (!current?.open || closing.current) return false;
    closing.current = true;
    setState("closing");
    const elements = [backdrop.current, panel.current].filter(
      (e): e is HTMLButtonElement | HTMLDivElement => Boolean(e),
    );
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const starts = elements.map((e) => ({
        opacity: getComputedStyle(e).opacity,
        transform: getComputedStyle(e).transform,
      }));
      motions.current.forEach((a) => a.cancel());
      motions.current = elements.map((e, index) =>
        e.animate(
          [starts[index], { opacity: 0, transform: index === 1 ? "translateY(-6px) scale(.88)" : "none" }],
          { duration: 160, easing: "ease-in", fill: "forwards" },
        ),
      );
      await Promise.allSettled(motions.current.map((a) => a.finished));
    }
    if (dialog.current !== current || !current.open) return false;
    current.close();
    setState("closed");
    return true;
  }

  async function navigate(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (await close()) router.push(href);
  }

  useEffect(() => {
    if (!mounted) return;
    const current = dialog.current;
    const opener = trigger.current;
    const previous = document.documentElement.style.overflow;
    closing.current = false;
    const position = () => {
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      const box = opener?.getBoundingClientRect();
      const vw = innerWidth / zoom;
      const vh = innerHeight / zoom;
      const right = box ? box.right / zoom : vw - 16;
      const bottom = box ? box.bottom / zoom : 64;
      current?.style.setProperty("--notice-right", `${Math.max(12, vw - right)}px`);
      current?.style.setProperty("--notice-top", `${Math.min(bottom + 12, vh - 140)}px`);
      if (current?.open) anchorMenu(opener, panel.current);
    };
    setPageOverflow("hidden");
    position();
    current?.showModal();
    anchorMenu(opener, panel.current);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (panel.current) {
        motions.current.push(
          panel.current.animate(
            [
              { opacity: 0, transform: "translateY(-8px) scale(.84)" },
              { opacity: 1, transform: "translateY(0) scale(1)" },
            ],
            { duration: 200, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" },
          ),
        );
      }
      if (backdrop.current) {
        motions.current.push(
          backdrop.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: "both" }),
        );
      }
    }
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      motions.current.forEach((a) => a.cancel());
      motions.current = [];
      current?.close();
      setPageOverflow(previous);
      closing.current = false;
      opener?.focus({ preventScroll: true });
    };
  }, [mounted]);

  const handleRefresh = () => {
    onRefresh();
    feed.refresh();
  };

  return (
    <div className={s.notifWrap}>
      <button
        ref={trigger}
        type="button"
        aria-label={tx("Open notifications")}
        aria-expanded={state === "open"}
        aria-controls={id}
        aria-haspopup="dialog"
        onClick={() => setState("open")}
        className={s.inbox}
      >
        <LiveIcon
          icon={Bell}
          signal={feed.loading ? undefined : `${queueTotal}-${items[0]?.id || "empty"}`}
          size={18}
          strokeWidth={1.8}
        />
        {totalBadge > 0 && (
          <span
            aria-label={tx("{0} unread notifications", totalBadge.toLocaleString(locale))}
            className={styles.counter}
          >
            {totalBadge > 99 ? `${(99).toLocaleString(locale)}+` : totalBadge.toLocaleString(locale)}
          </span>
        )}
      </button>
      {mounted && (
        <dialog
          id={id}
          ref={dialog}
          className={styles.dialog}
          aria-label={tx("Notifications")}
          data-state={state}
          onCancel={(event) => {
            event.preventDefault();
            void close();
          }}
        >
          <button
            ref={backdrop}
            type="button"
            tabIndex={-1}
            className={styles.backdrop}
            aria-label={tx("Close notifications")}
            onClick={() => {
              void close();
            }}
          />
          <div ref={panel} className={styles.panel}>
            <div className={styles.popupHeader}>
              <h2>
                {tx("Notifications")}
                {totalBadge > 0 && (
                  <span
                    className={styles.headerCount}
                    aria-label={tx("{0} unread notifications", totalBadge.toLocaleString(locale))}
                  >
                    {totalBadge.toLocaleString(locale)}
                  </span>
                )}
              </h2>
              <div className={styles.popupHeaderActions}>
                <button
                  type="button"
                  className={`${styles.iconButton} ${feed.refreshing ? styles.spinning : ""}`}
                  aria-label={tx("Refresh")}
                  title={tx("Refresh")}
                  onClick={handleRefresh}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
                {unreadDb > 0 && (
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={tx("Mark all read")}
                    title={tx("Mark all read")}
                    disabled={Boolean(actions.busy)}
                    onClick={() => {
                      void actions.markRead();
                    }}
                  >
                    <CheckCheck size={18} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  autoFocus
                  className={styles.iconButton}
                  aria-label={tx("Close notifications")}
                  onClick={() => {
                    void close();
                  }}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className={styles.popupList}>
              {queues.length > 0 && (
                <div className={s.queueAlerts} role="region" aria-label={tx("Review queues")}>
                  <p className={s.queueAlertsTitle}>{tx("Review queues")}</p>
                  {queues.map((q) => (
                    <Link
                      key={q.key}
                      href={q.href}
                      className={s.queueAlertRow}
                      onClick={(event) => {
                        void navigate(event, q.href);
                      }}
                    >
                      <span className={s.queueAlertIcon}>
                        <q.icon size={17} aria-hidden="true" />
                      </span>
                      <span className={s.queueAlertLabel}>{tx(q.label)}</span>
                      <b className={s.navCount}>{q.count.toLocaleString(locale)}</b>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              )}
              {feed.error && (
                <div role="alert" className={styles.error}>
                  <span>{tx(feed.error)}</span>
                  <button type="button" onClick={feed.refresh}>
                    {tx("Retry")}
                  </button>
                </div>
              )}
              {actions.error && (
                <div role="alert" className={styles.error}>
                  <span>{tx(actions.error)}</span>
                  <button type="button" onClick={actions.retry}>
                    {tx("Retry")}
                  </button>
                </div>
              )}
              {feed.loading && <LoadingSpinner label="Loading notifications…" className={styles.loading} />}
              {!feed.loading && !feed.error && items.length === 0 && queues.length === 0 && (
                <NotificationEmpty unreadOnly />
              )}
              {items.map((item) => (
                <NotificationItem
                  key={item.id}
                  item={item}
                  compact
                  fallbackHref={ROUTES.admin.dashboard}
                  busy={Boolean(actions.busy)}
                  onRead={(notifId) => {
                    void actions.markRead(notifId);
                  }}
                  onNavigate={(event, href) => {
                    void navigate(event, href);
                  }}
                />
              ))}
            </div>
            <div className={styles.popupFooter}>
              <Link
                href={queues[0]?.href || ROUTES.admin.dashboard}
                onClick={(event) => {
                  void navigate(event, queues[0]?.href || ROUTES.admin.dashboard);
                }}
              >
                {tx(queues[0] ? "Review queues" : "Overview")}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
