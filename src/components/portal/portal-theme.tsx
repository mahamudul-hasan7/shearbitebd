import type { ReactNode } from "react";
import type { PortalRole } from "@/types/navigation";
import { DemoUpdatesProvider } from "./demo-role-switcher";
import styles from "./portal-theme.module.css";
export function PortalTheme({
  role,
  children,
  workspace = false,
}: {
  role: PortalRole;
  children: ReactNode;
  workspace?: boolean;
}) {
  return (
    <div className={styles.theme} data-portal-role={role}>
      {workspace ? <DemoUpdatesProvider>{children}</DemoUpdatesProvider> : children}
    </div>
  );
}
