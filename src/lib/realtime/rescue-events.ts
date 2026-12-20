import { EventEmitter } from "node:events";

export interface RescueRealtimeEvent {
  type:
    | "donation.created"
    | "donation.cancelled"
    | "donation.expiring"
    | "claim.created"
    | "claim.cancelled"
    | "mission.accepted"
    | "mission.released"
    | "handover.verified"
    | "distribution.completed"
    | "incident.updated"
    | "rescue.closed"
    | "support.created"
    | "auth.recovery"
    | "location.updated";
  summary: string;
  claimId?: string;
  at: string;
}

const globalForEvents = globalThis as unknown as {
  sharebiteRescueBus?: EventEmitter;
};

const bus =
  globalForEvents.sharebiteRescueBus ??
  (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForEvents.sharebiteRescueBus = emitter;
    return emitter;
  })();

export function emitRescueEvent(
  type: RescueRealtimeEvent["type"],
  summary: string,
  meta?: { claimId?: string },
) {
  const payload: RescueRealtimeEvent = {
    type,
    summary,
    ...(meta?.claimId ? { claimId: meta.claimId } : {}),
    at: new Date().toISOString(),
  };
  bus.emit("rescue", payload);
}

export function subscribeRescueEvents(
  listener: (event: RescueRealtimeEvent) => void,
) {
  bus.on("rescue", listener);
  return () => {
    bus.off("rescue", listener);
  };
}
