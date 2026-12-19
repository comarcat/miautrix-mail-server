import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "../../../i18n";
import { PasswordSessionsCard } from "./PasswordSessionsCard";

describe("PasswordSessionsCard", () => {
  it("renders the disabled later-version state without a security preview provider", () => {
    render(<I18nProvider><PasswordSessionsCard /></I18nProvider>);
    expect(screen.getByRole("heading", { name: "Active sessions" })).toBeInTheDocument();
    expect(screen.getByText("Session management will be available in a later version.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close all others" })).toBeDisabled();
  });
});
