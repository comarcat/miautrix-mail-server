import type { ReactNode } from "react";
import { SecurityPreviewContext, type SecurityPreviewState } from "./securityPreviewState";

export function SecurityPreviewProvider({ value, children }: { value: SecurityPreviewState; children: ReactNode }) {
  return <SecurityPreviewContext.Provider value={value}>{children}</SecurityPreviewContext.Provider>;
}
