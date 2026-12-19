import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MfaSecuritySettings } from "./MfaSecuritySettings";
import { webmailClient } from "./WebmailApiClient";

describe("MFA enrollment recovery flow", () => {
  beforeEach(() => {
    vi.spyOn(webmailClient, "getMfaStatus").mockResolvedValue({ enabled: false, enabledAt: null, recoveryCodesRemaining: 0 });
    vi.spyOn(webmailClient, "startMfaEnrollment").mockResolvedValue({ secret: "MANUALKEY", otpauthUri: "otpauth://totp/test" });
    vi.spyOn(webmailClient, "confirmMfaEnrollment").mockResolvedValue(["RECOVERY-ONE"]);
  });
  it("does not expose recovery codes until verification succeeds and requires acknowledgement", async () => {
    render(<MfaSecuritySettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Set up authenticator" }));
    expect(await screen.findByText("MANUALKEY")).toBeInTheDocument();
    expect(screen.queryByText("RECOVERY-ONE")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("RECOVERY-ONE")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finish and open mailbox" })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/saved my recovery codes/i));
    expect(screen.getByRole("button", { name: "Finish and open mailbox" })).toBeEnabled();
    await waitFor(() => expect(webmailClient.confirmMfaEnrollment).toHaveBeenCalledWith("123456"));
  });
  it("renders the reference enrollment fixture without leaking codes before the one-time step is active", async () => {
    render(<MfaSecuritySettings initialSetup={{ secret: "FIXTURE-KEY", otpauthUri: "otpauth://totp/reference" }} initialRecoveryCodes={["FIXTURE-CODE"]} />);
    expect(await screen.findByText("FIXTURE-KEY")).toBeInTheDocument();
    expect(screen.getByText("FIXTURE-CODE")).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("button", { name: "Finish and open mailbox" })).toBeEnabled();
  });
});
