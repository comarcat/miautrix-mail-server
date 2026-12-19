import { useContext } from "react";
import { SecurityPreviewContext } from "./securityPreviewState";

export function useSecurityPreview() {
  return useContext(SecurityPreviewContext);
}
