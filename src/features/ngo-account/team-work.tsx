"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { apiRequest } from "@/services/http";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";

export type TeamAccess = {
  id: string;
  organization: string;
  status: "ACTIVE" | "INVITED";
  role: "COORDINATOR" | "FIELD_STAFF" | "VIEWER";
};
type Work = {
  offers: {
    id: string;
    title: string;
    estimatedMeals: number;
    allergens: string[];
    storageCondition: string;
    windowEnd: string;
    safePickupDeadline: string;
    pickupAddress: { area: string };
  }[];
  claims: {
    id: string;
    title: string;
    meals: number;
    capacity: number;
    requiredAddress: string | null;
    status: string;
  }[];
  addresses: { id: string; label: string; area: string }[];
};
const labels = {
  COORDINATOR: "Rescue Coordinator",
  FIELD_STAFF: "Field Distribution Staff",
  VIEWER: "Audit Viewer",
};

export function TeamWork({
  team,
  update,
}: {
  team: TeamAccess;
  update: (action: string) => void;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const [work, setWork] = useState<Work>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (team.status !== "ACTIVE") return;
    const controller = new AbortController();
    apiRequest<Work>("/api/ngo/team/work?id=" + encodeURIComponent(team.id), {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setWork(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
          setWork(undefined);
        }
      });
    return () => controller.abort();
  }, [team.id, team.status, revision]);

  async function perform(action: string, payload?: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (payload) {
        await apiRequest(
          action === "claim" ? "/api/claims" : "/api/distributions",
          {
            method: "POST",
            body: JSON.stringify({ teamId: team.id, ...payload }),
          },
        );
        setNotice(
          action === "claim" ? "Claim confirmed" : "Distribution recorded",
        );
        setWork(undefined);
        setRevision((x) => x + 1);
      } else {
        await apiRequest("/api/ngo/team", {
          method: "PATCH",
          body: JSON.stringify({ id: team.id, action }),
        });
        update(action);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  function distribute(event: FormEvent<HTMLFormElement>, claimId: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void perform("distribute", {
      claimId,
      input: {
        mealsDistributed: Number(data.get("meals")),
        beneficiariesServed: Number(data.get("people")),
        addressId: data.get("location"),
        beneficiaryConsentConfirmed: data.has("consent"),
      },
    });
  }

  return (
    <section className="liquid-glass-card grid min-w-0 gap-3 rounded-2xl p-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">
          {team.organization} · {tx(labels[team.role])}
        </h2>
        {team.status === "ACTIVE" && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              setError("");
              setRevision((x) => x + 1);
            }}
          >
            {tx("Refresh")}
          </Button>
        )}
      </div>
      {error && <Alert tone="danger" title={tx(error)} />}
      {notice && <Alert tone="success" title={tx(notice)} />}
      {team.status === "INVITED" ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void perform("accept")}>
            {tx("Accept invitation")}
          </Button>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => void perform("decline")}
          >
            {tx("Decline")}
          </Button>
        </div>
      ) : (
        work && (
          <>
            {team.role === "COORDINATOR" && (
              <div className="grid gap-3">
                <h3 className="font-bold">{tx("Available food")}</h3>
                {!work.offers.length && (
                  <p>{tx("No matching food posts right now.")}</p>
                )}
                {work.offers.map((item) => (
                  <details key={item.id} className="rounded-xl bg-white/75 p-3">
                    <summary className="cursor-pointer font-semibold">
                      {item.title} · {item.estimatedMeals} {tx("Meals")} ·{" "}
                      {item.pickupAddress.area}
                    </summary>
                    <p className="my-2">
                      {tx("Pickup deadline")} ·{" "}
                      {new Date(
                        Math.min(
                          Date.parse(item.windowEnd),
                          Date.parse(item.safePickupDeadline),
                        ),
                      ).toLocaleString(language === "bn" ? "bn-BD" : "en-GB")}
                    </p>
                    <p>
                      {tx("Storage condition")} ·{" "}
                      {tx(item.storageCondition.replaceAll("_", " "))}
                    </p>
                    <p className="mb-2">
                      {tx("Allergens")} ·{" "}
                      {item.allergens.join(", ") || tx("Not specified")}
                    </p>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void perform("claim", { donationId: item.id })
                      }
                    >
                      {tx("Claim for this team")}
                    </Button>
                  </details>
                ))}
              </div>
            )}
            <h3 className="font-bold">{tx("Team rescues")}</h3>
            {!work.claims.length && <p>{tx("No team rescues yet.")}</p>}
            {work.claims.map((item) => (
              <div key={item.id} className="rounded-xl bg-white/75 p-3">
                <strong>{item.title}</strong> · {tx(item.status)} · {item.meals}{" "}
                {tx("Meals")}
                {item.capacity > 0 && team.role === "FIELD_STAFF" && (
                  <form
                    onSubmit={(e) => distribute(e, item.id)}
                    className="mt-3 grid gap-3 sm:grid-cols-2"
                  >
                    <Input
                      id={item.id + "-meals"}
                      name="meals"
                      label={tx("Meals distributed")}
                      type="number"
                      min={1}
                      max={item.capacity}
                      required
                    />
                    <Input
                      id={item.id + "-people"}
                      name="people"
                      label={tx("People served")}
                      type="number"
                      min={1}
                      max={item.capacity}
                      required
                    />
                    <Select
                      name="location"
                      id={item.id + "-location"}
                      label={tx("Distribution address")}
                      required
                    >
                      {work.addresses
                        .filter(
                          (a) =>
                            !item.requiredAddress ||
                            a.id === item.requiredAddress,
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label} · {a.area}
                          </option>
                        ))}
                    </Select>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="consent" required />
                      {tx("I confirm beneficiary privacy and consent.")}
                    </label>
                    <Button disabled={busy} type="submit">
                      {tx("Record distribution")}
                    </Button>
                  </form>
                )}
              </div>
            ))}
          </>
        )
      )}
    </section>
  );
}
