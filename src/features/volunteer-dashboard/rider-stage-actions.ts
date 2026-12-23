import type { MissionStage } from "./volunteer-types";

export const RIDER_STAGE_ACTIONS: Partial<Record<MissionStage, string>> = {
  en_route_pickup: "Start pickup trip",
  at_pickup: "I have arrived at pickup",
  en_route_dropoff: "Start delivery trip",
  at_dropoff: "I have arrived at the NGO",
};
