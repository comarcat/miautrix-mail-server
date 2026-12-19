import { createContext } from "react";
import type { SieveFilterRule } from "../../../types";

export interface SecurityPreviewState {
  mfaSetup?: { secret: string; otpauthUri: string };
  recoveryCodes?: string[];
  initialRule?: SieveFilterRule;
  deviceToken?: string;
  deviceName?: string;
}

export const SecurityPreviewContext = createContext<SecurityPreviewState | null>(null);
