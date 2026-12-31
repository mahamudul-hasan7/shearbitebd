"use client";
import { useClock } from "@/lib/hooks/use-clock";

export function useDiscoveryClock() {
  return useClock() ?? 0;
}
