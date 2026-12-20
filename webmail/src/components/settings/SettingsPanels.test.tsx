import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MailSignature, SieveFilterRule } from "../../types";
import { I18nProvider } from "../../i18n";
import { webmailClient } from "../WebmailApiClient";
import { GeneralSettings } from "./GeneralSettings";
import { SignatureSettings } from "./SignatureSettings";
import { FolderSettings } from "./FolderSettings";
import { OutOfOfficeSettings } from "./OutOfOfficeSettings";
import { ConnectedDevicesCard } from "./ConnectedDevicesCard";
import { SettingsSignOut } from "./SettingsSignOut";

const renderWithI18n = (node: React.ReactNode) => render(<I18nProvider>{node}</I18nProvider>);

describe("rebuilt settings panels", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("renders general settings and changes the language", () => {
    const setLanguage = vi.fn();
    const rule: SieveFilterRule = { id: "r1", name: "Move contracts", field: "subject", comparator: "contains", value: "Contract", action: "fileinto", active: true };
    renderWithI18n(<GeneralSettings language="es" setLanguage={setLanguage} theme="light" setTheme={vi.fn()} refreshInterval="5m" setRefreshInterval={vi.fn()} rule={rule} openSection={vi.fn()} installPrompt={null} ios={true} standalone={false} onInstall={vi.fn()} />);
    expect(screen.getByRole("heading", { name: /general/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/interface language|idioma de la interfaz/i), { target: { value: "en" } });
    expect(setLanguage).toHaveBeenCalledWith("en");
  });

  it("shows an install action when the browser prompt is available", () => {
    const onInstall = vi.fn();
    const prompt = { prompt: vi.fn(), userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }) } as any;
    renderWithI18n(<GeneralSettings language="en" setLanguage={vi.fn()} theme="light" setTheme={vi.fn()} refreshInterval="5m" setRefreshInterval={vi.fn()} openSection={vi.fn()} installPrompt={prompt} ios={false} standalone={false} onInstall={onInstall} />);
    expect(screen.getAllByRole("button", { name: "Install" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Install" }));
    expect(onInstall).toHaveBeenCalledOnce();
  });

  it("shows instructions on iOS when there is no browser prompt", () => {
    renderWithI18n(<GeneralSettings language="en" setLanguage={vi.fn()} theme="light" setTheme={vi.fn()} refreshInterval="5m" setRefreshInterval={vi.fn()} openSection={vi.fn()} installPrompt={null} ios standalone={false} onInstall={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: "How to install" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "How to install" }));
    expect(screen.getByText(/share.*add to home screen/i)).toBeInTheDocument();
  });

  it("shows Installed in standalone mode", () => {
    renderWithI18n(<GeneralSettings language="en" setLanguage={vi.fn()} theme="light" setTheme={vi.fn()} refreshInterval="5m" setRefreshInterval={vi.fn()} openSection={vi.fn()} installPrompt={null} ios={false} standalone onInstall={vi.fn()} />);
    expect(screen.getAllByText("App installed").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Install" })).not.toBeInTheDocument();
  });

  it("renders signatures and edits the signature name", () => {
    const signature: MailSignature = { id: "sig1", name: "Primary", contentText: "Elena", contentHtml: "<p>Elena</p>", isDefault: true };
    const onName = vi.fn();
    renderWithI18n(<SignatureSettings signatures={[signature]} name="Primary" content="Elena" html="<p>Elena</p>" isDefault editingId={null} onName={onName} onContent={vi.fn()} onHtml={vi.fn()} onDefault={vi.fn()} onSave={vi.fn()} onNew={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Primary")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Signature name"), { target: { value: "Updated" } });
    expect(onName).toHaveBeenCalledWith("Updated");
  });

  it("renders folders and opens the rename form", async () => {
    vi.spyOn(webmailClient, "getFolders").mockResolvedValue({ data: [{ id: "f1", name: "Projects", role: "custom", parentId: null, unreadEmails: 0, totalEmails: 3, icon: "folder", mailboxId: "mb1", quotaBytes: 0, usedBytes: 0 }] });
    vi.spyOn(webmailClient, "renameFolder").mockResolvedValue({ data: { id: "f1", name: "Projects 2026", role: "custom", unreadEmails: 0, totalEmails: 3, icon: "folder" } });
    renderWithI18n(<FolderSettings mailboxId="mb1" />);
    await screen.findByText("Projects");
    fireEvent.click(screen.getByRole("button", { name: "Rename Projects" }));
    expect(await screen.findByRole("textbox", { name: "Folder name" })).toHaveValue("Projects");
    fireEvent.change(screen.getByRole("textbox", { name: "Folder name" }), { target: { value: "Projects 2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(webmailClient.renameFolder).toHaveBeenCalledWith("mb1", "f1", "Projects 2026"));
  });

  it("renders out-of-office settings and saves the vacation script", async () => {
    vi.spyOn(webmailClient, "getSieveScripts").mockResolvedValue([]);
    vi.spyOn(webmailClient, "saveSieveScript").mockResolvedValue({ id: "vacation" });
    vi.spyOn(webmailClient, "setSieveScriptActive").mockResolvedValue(undefined);
    renderWithI18n(<OutOfOfficeSettings mailboxId="mb1" />);
    await screen.findByRole("heading", { name: /out of office/i });
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Away" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Back soon" } });
    fireEvent.click(screen.getByRole("button", { name: "Save out of office" }));
    await waitFor(() => expect(webmailClient.saveSieveScript).toHaveBeenCalledWith("mb1", expect.any(String), expect.stringContaining("Away"), undefined));
  });

  it("renders the device card and downloads the Apple profile", async () => {
    vi.spyOn(webmailClient, "listDevices").mockResolvedValue([]);
    const download = vi.spyOn(webmailClient, "downloadAttachment").mockResolvedValue();
    renderWithI18n(<ConnectedDevicesCard />);
    await screen.findByRole("heading", { name: "Connected devices and mobile" });
    fireEvent.click(screen.getByRole("button", { name: "iPhone/Mac profile" }));
    await waitFor(() => expect(download).toHaveBeenCalledWith("/api/v1/webmail/mobileconfig", "miautrix-mail.mobileconfig"));
  });

  it("renders the mobile settings sign-out row and invokes the production handler", () => {
    const onSignOut = vi.fn();
    renderWithI18n(<SettingsSignOut onSignOut={onSignOut} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});
