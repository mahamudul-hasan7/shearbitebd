import { isDemoMode } from "../../../scripts/demo-mode.mjs";
import { isDemoAccount } from "@/lib/demo-data";

export function allowDemoTools() {
  return process.env.NEXT_PUBLIC_DEMO_BUILD === "true" && isDemoMode();
}

export function disabledDemoIdentity(email: string) {
  return (
    !allowDemoTools() &&
    (isDemoAccount(email) ||
      /^admin(?:-[0-9a-f]+)?@sharebite\.local$/i.test(email))
  );
}
