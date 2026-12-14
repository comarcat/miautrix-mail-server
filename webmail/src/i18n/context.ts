import { createContext } from "react";
import type { Preferences } from "./core";

export const PreferencesContext = createContext<Preferences | null>(null);
