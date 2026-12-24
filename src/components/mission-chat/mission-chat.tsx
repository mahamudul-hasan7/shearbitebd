"use client";

import { Lock, MessageCircle, Send, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { createRequestId } from "@/lib/request-id";
import { usePortalOverlayFocus } from "@/components/layout/portal-frame";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./mission-chat.module.css";

type Message = {
  id: number; body: string; createdAt: string;
  sender: { id: string; displayName: string; role: "DONOR" | "NGO" | "VOLUNTEER" };
};
type Page = { messages: Message[]; more: boolean; closed?: boolean };
const roleLabel = { DONOR: "Donor", NGO: "NGO", VOLUNTEER: "Rider" };
const json = { "Content-Type": "application/json" };

export function MissionChat({
  claimId,
  userId,
  title,
  closed = false,
}: {
  claimId: string;
  userId: string;
  title: string;
  closed?: boolean;
}) {
  const tx = useUiText(), { language } = useLanguage();
  const endpoint = `/api/claims/${encodeURIComponent(claimId)}/messages`;
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null), list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [unread, setUnread] = useState(0);
  usePortalOverlayFocus(open);
  const [serverClosed, setServerClosed] = useState(closed);
  const isClosed = closed || serverClosed;
  const [messages, setMessages] = useState<Message[]>([]), [loaded, setLoaded] = useState(false);
  const [more, setMore] = useState(false), [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState(""), [sending, setSending] = useState(false);
  const [feedError, setFeedError] = useState(false), [sendError, setSendError] = useState(false);
  const [revision, setRevision] = useState(0);
  const retry = useRef<{ body: string; id: string } | null>(null);
  const sendingLock = useRef(false), pinBottom = useRef(true), olderAnchor = useRef(0);
  const readThrough = useRef(0), readBusy = useRef(false);
  const pageRequest = useRef<AbortController | null>(null);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    let busy = false, latest = 0;
    async function sync() {
      if (busy || controller.signal.aborted || document.hidden) return;
      busy = true;
      try {
        if (!open) {
          const response = await fetch(endpoint + "?summary=1", { signal: controller.signal, cache: "no-store" });
          if (!response.ok) throw new Error();
          const data: { unread: number; closed?: boolean } = await response.json();
          if (!controller.signal.aborted) {
            setUnread(data.unread);
            if (typeof data.closed === "boolean") setServerClosed(data.closed);
          }
          return;
        }
        const response = await fetch(endpoint + (latest ? `?after=${latest}` : ""), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) {
          if (response.status === 401 || response.status === 404 || response.status === 403) dialog.current?.close();
          throw new Error();
        }
        const data: Page = await response.json();
        if (controller.signal.aborted) return;
        if (!latest) {
          setMessages(data.messages);
          setMore(data.more);
        } else if (data.messages.length) {
          setMessages(previous => [...previous, ...data.messages]);
        }
        if (typeof data.closed === "boolean") setServerClosed(data.closed);
        latest = data.messages.at(-1)?.id ?? latest;
        setLoaded(true);
        setFeedError(false);
        setRevision(value => value + 1);
      } catch {
        if (!controller.signal.aborted) {
          setFeedError(true);
          if (!open) setUnread(0);
        }
      } finally { busy = false; }
    }
    wake.current = sync;
    void sync();
    if (isClosed) {
      return () => {
        controller.abort();
        pageRequest.current?.abort();
      };
    }
    const timer = window.setInterval(sync, open ? 2000 : 5000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      controller.abort();
      pageRequest.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [endpoint, isClosed, open]);

  useLayoutEffect(() => {
    const node = list.current;
    if (!open || !node) return;
    if (olderAnchor.current) {
      node.scrollTop += node.scrollHeight - olderAnchor.current;
      olderAnchor.current = 0;
    } else if (pinBottom.current) node.scrollTop = node.scrollHeight;
  }, [messages, open]);

  const lastId = messages.at(-1)?.id ?? 0;
  const [atBottom, setAtBottom] = useState(true);
  useEffect(() => {
    if (!open || !loaded || !atBottom || document.hidden || readBusy.current || lastId <= readThrough.current) return;
    readBusy.current = true;
    void fetch(endpoint, { method: "PATCH", headers: json, body: JSON.stringify({ lastId }) })
      .then(response => {
        if (response.ok) { readThrough.current = lastId; setUnread(0); }
      }).catch(() => {}).finally(() => { readBusy.current = false; });
  }, [atBottom, endpoint, lastId, loaded, open, revision]);

  async function earlier() {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    const controller = new AbortController();
    pageRequest.current = controller;
    try {
      const response = await fetch(endpoint + `?before=${messages[0].id}`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const data: Page = await response.json();
      if (controller.signal.aborted) return;
      olderAnchor.current = list.current?.scrollHeight ?? 0;
      pinBottom.current = false;
      setMessages(previous => [...data.messages, ...previous]);
      setMore(data.more);
    } catch { if (!controller.signal.aborted) setFeedError(true); }
    finally { if (!controller.signal.aborted) setLoadingOlder(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (isClosed || !body || sendingLock.current) return;
    sendingLock.current = true;
    setSending(true);
    setSendError(false);
    try {
      if (retry.current?.body !== body) retry.current = { body, id: createRequestId() };
      const response = await fetch(endpoint, { method: "POST", headers: json, body: JSON.stringify({ body, requestId: retry.current.id }) });
      if (response.status === 409) {
        retry.current = null;
        setServerClosed(true);
        setSendError(false);
        return;
      }
      if (!response.ok) throw new Error();
      retry.current = null;
      setDraft("");
      pinBottom.current = true;
      wake.current();
    } catch { setSendError(true); }
    finally { sendingLock.current = false; setSending(false); }
  }

  return <>
    <button type="button" className={styles.trigger} aria-haspopup="dialog" onClick={() => {
      pinBottom.current = true; setAtBottom(true); setLoaded(false); setMore(false); setMessages([]); setLoadingOlder(false);
      dialog.current?.showModal(); setOpen(true);
    }}>
      <MessageCircle size={17} aria-hidden="true" /><span className="max-sm:sr-only">{tx("Mission chat")}</span>
      {isClosed && <span className={styles.closedTag}>{tx("Chat closed")}</span>}
      {unread > 0 && <span className={styles.badge} aria-label={tx("{0} unread messages", unread)}>{unread.toLocaleString(language)}</span>}
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} className={styles.dialog} onClose={() => setOpen(false)}>
      <div className={styles.shell}>
        <header className={styles.head}>
          <div><h2 id={titleId}>{tx("Mission chat")}</h2><p>{title}</p></div>
          <button type="button" aria-label={tx("Close chat")} onClick={() => dialog.current?.close()}><X size={20} /></button>
        </header>
        <div className={styles.messages} ref={list} onScroll={event => {
          const node = event.currentTarget;
          pinBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 32;
          setAtBottom(pinBottom.current);
        }}>
          {more && <button type="button" className={styles.earlier} disabled={loadingOlder} onClick={earlier}>{tx("Earlier messages")}</button>}
          {!loaded && !feedError && <p role="status">{tx("Loading messages…")}</p>}
          {loaded && !messages.length && (
            <p className={styles.empty}>
              {tx(isClosed ? "No messages were recorded during this mission." : "Coordinate pickup or delivery with the people on this mission.")}
            </p>
          )}
          <ol aria-label={tx("Mission messages")} aria-live="polite" aria-relevant="additions">
            {messages.map(message => <li key={message.id} data-own={message.sender.id === userId}>
              <div className={styles.byline}><strong>{message.sender.displayName}</strong> · {tx(roleLabel[message.sender.role])}</div>
              <p className={styles.bubble} dir="auto">{message.body}</p>
              <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString(language === "bn" ? "bn-BD" : "en-BD", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
            </li>)}
          </ol>
        </div>
        {feedError && <p role="status" className={styles.feedback}>{tx("Chat could not update. Reconnecting…")}</p>}
        {sendError && <p role="alert" className={styles.feedback}>{tx("Message could not be sent. Try sending again.")}</p>}
        {isClosed ? (
          <div role="status" className={styles.closedNotice}>
            <Lock size={15} aria-hidden="true" />
            <span>{tx("Mission chat is closed. Previous messages stay read-only.")}</span>
          </div>
        ) : (
          <form onSubmit={send} className={styles.composer}>
            <input aria-label={tx("Write a message")} placeholder={tx("Write a message")} value={draft} maxLength={1000} readOnly={sending} onChange={event => { setDraft(event.target.value); setSendError(false); }} />
            <button type="submit" aria-label={tx("Send message")} disabled={!draft.trim() || sending}><Send size={19} /></button>
          </form>
        )}
      </div>
    </dialog>
  </>;
}
