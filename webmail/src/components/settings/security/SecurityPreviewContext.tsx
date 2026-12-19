import { createContext, useContext } from "react";

export interface SecurityPreviewState {
  activeSection: "security" | "devices" | "rules";
  mfaSetup?: { secret: string; otpauthUri: string };
  recoveryCodes?: string[];
  deviceToken?: string;
  deviceName?: string;
  showPasswordSessions?: boolean;
}

const SecurityPreviewContext = createContext<SecurityPreviewState | null>(null);

export const SecurityPreviewProvider = SecurityPreviewContext.Provider;
export const useSecurityPreview = () => useContext(SecurityPreviewContext);
