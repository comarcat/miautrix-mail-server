import { useState } from "react";

/** Session state shared by authentication and the authenticated route shell. */
export function useSession() {
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [currentUserEmail, setCurrentUserEmail] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");
  const [currentUserRoles, setCurrentUserRoles] = useState<string[]>([]);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  return {
    sessionExpired, setSessionExpired,
    isAuthenticated, setIsAuthenticated,
    isInitializing, setIsInitializing,
    currentUserEmail, setCurrentUserEmail,
    currentUserId, setCurrentUserId,
    currentUserRoles, setCurrentUserRoles,
    mustChangePassword, setMustChangePassword,
  };
}
