"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LifeBuoy, Send, ShieldAlert } from "lucide-react";
import { PortalShell } from "@/components/layout/portal-shell";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/services/http";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";

interface SupportTicketRow {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

const CATEGORIES = [
  { value: "RESCUE", label: "Active rescue or handover help" },
  { value: "VERIFICATION", label: "Account verification status" },
  { value: "ACCOUNT", label: "Profile or access update" },
  { value: "TECHNICAL", label: "Technical bug or app issue" },
  { value: "OTHER", label: "Other question" },
] as const;

export function SupportView({ role }: { role: "donor" | "ngo" }) {
  const tx = useUiText();
  const locale = getUiLocale();
  const routes = role === "donor" ? ROUTES.donor : ROUTES.ngo;
  const rescues = role === "donor" ? ROUTES.donor.donations : ROUTES.ngo.claims;

  const [category, setCategory] = useState<string>("RESCUE");
  const [subject, setSubject] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [submittedTicket, setSubmittedTicket] = useState<string>();
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ tickets: SupportTicketRow[] }>("/api/support", { signal: controller.signal })
      .then((res) => setTickets(res.tickets))
      .catch(() => {
        // Keep form usable even if history fetch is skipped.
      });
    return () => controller.abort();
  }, [submittedTicket]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setSubmittedTicket(undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ticketId: string }>("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          referenceId: referenceId.trim() || undefined,
          message: message.trim(),
        }),
      });
      setSubmittedTicket(res.ticketId);
      setSubject("");
      setReferenceId("");
      setMessage("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send support request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PortalShell
      role={role}
      activeHref={routes.support}
      title={tx("Help & rescue issues")}
      description={tx("Send a request to platform operators or open a live rescue incident.")}
      notificationHref={routes.notifications}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.9fr)] lg:items-start">
        <Card>
          <CardHeader
            title={tx("Contact platform operators")}
            description={tx("Requests are saved and routed directly to active admin operators.")}
            action={<LifeBuoy className="size-5 text-brand-700" />}
          />
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4">
              {submittedTicket && (
                <Alert
                  tone="success"
                  title={tx("Support ticket created: {0}", submittedTicket)}
                  description={tx("Your request was recorded and sent to ShareBite BD operators.")}
                />
              )}
              {error && <Alert tone="danger" title={tx("Could not submit request")} description={tx(error)} />}

              <label className="grid gap-1.5 text-sm font-bold text-ink-900">
                <span>{tx("Topic")}</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-11 rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-ink-900"
                >
                  {CATEGORIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {tx(item.label)}
                    </option>
                  ))}
                </select>
              </label>

              <Input
                label={tx("Subject")}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={tx("Short summary of what you need")}
                required
                minLength={4}
                maxLength={120}
              />

              <Input
                label={tx("Related rescue or claim ID (optional)")}
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="don-... / clm-..."
                maxLength={120}
              />

              <Textarea
                label={tx("Details")}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={tx("Explain what happened and how operators can help.")}
                required
                minLength={10}
                maxLength={1500}
                rows={4}
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={submitting}
                  leftIcon={submittedTicket ? <CheckCircle2 className="size-4" /> : <Send className="size-4" />}
                >
                  {submitting ? tx("Sending request...") : tx("Submit support request")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="grid gap-5">
          <Card>
            <CardHeader
              title={tx("Report an issue with a rescue")}
              action={<ShieldAlert className="size-5 text-amber-600" />}
            />
            <CardContent className="grid gap-4 text-sm">
              <p className="leading-6 text-muted-600">
                {tx("অনুদান বা claim খুলে “Report an issue” বেছে নিন। বর্ণনা ও প্রয়োজন হলে ছবি যোগ করলে report সংরক্ষিত হবে। চলমান rescue-এ report হলে handover সাময়িকভাবে থামবে এবং operator review প্রয়োজন হবে।")}
              </p>
              <ButtonLink href={rescues} variant="outline">
                {tx("Open my rescues")}
              </ButtonLink>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={tx("Recent support requests")} />
            <CardContent>
              {tickets.length === 0 ? (
                <p className="text-xs leading-5 text-muted-600">
                  {tx("Submitted requests will appear here with their ticket ID.")}
                </p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {tickets.map((ticket) => (
                    <li key={ticket.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="font-bold text-ink-900">{ticket.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-600">{ticket.message}</p>
                      <p className="mt-1 text-[11px] font-medium text-muted-500">
                        {new Date(ticket.createdAt).toLocaleString(locale)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
