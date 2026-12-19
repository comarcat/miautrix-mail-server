import { createContext } from "react";
import type { SieveFilterRule } from "../../../types";

export interface SecurityPreviewState {
  activeSection: "security" | "devices" | "rules";
  mfaSetup?: { secret: string; otpauthUri: string };
  recoveryCodes?: string[];
  initialRule?: SieveFilterRule;
  deviceToken?: string;
  deviceName?: string;
  showPasswordSessions?: boolean;
}

export const SecurityPreviewContext = createContext<SecurityPreviewState | null>(null);
