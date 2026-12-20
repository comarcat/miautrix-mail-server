import { useRef } from "react";
import { sanitizeSignatureHtml } from "./signaturePreview";
import { Select, Switch } from "../ui";
import { composeIcons } from "../ui/icons";
import { settingsIcons } from "../ui/icons";
import { useI18n } from "../../i18n";
import type { MailSignature } from "../../types";

type Props = {
  signatures: MailSignature[]; name: string; content: string; html: string; isDefault: boolean;
  editingId: string | null; onName: (value: string) => void; onContent: (value: string) => void;
  onHtml: (value: string) => void; onDefault: (value: boolean) => void; onSave: (event: React.FormEvent<HTMLFormElement>) => void;
  onNew: () => void; onEdit: (signature: MailSignature) => void; onDelete: (id: string) => void;
};

export function SignatureSettings({ signatures, name, content, html, isDefault, editingId, onName, onContent, onHtml, onDefault, onSave, onNew, onEdit, onDelete }: Props) {
  const { t } = useI18n();
  const editorRef = useRef<HTMLDivElement>(null);
  const AddIcon = composeIcons.add;
  const CheckIcon = settingsIcons.check;
  const editorHtml = sanitizeSignatureHtml(html || content.replace(/\n/g, "<br>"));
  const toolbar = [
    ["format_bold", "settings.signatureBold", "bold"],
    ["format_italic", "settings.signatureItalic", "italic"],
    ["link", "settings.signatureLink", "createLink"],
    ["image", "settings.signatureImage", "insertImage"],
  ] as const;
  return <main className="min-w-0 bg-light-surface-container-lowest pt-gutter-xl text-light-on-surface">
    <div className="w-full max-w-[896px] flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div><h1 className="font-headline text-headline-md text-light-primary">{t("settings.signatureTitle")}</h1><p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant">{t("settings.signatureDescription")}</p></div>
          <button type="button" onClick={onNew} className="inline-flex min-h-11 items-center gap-gutter-xs rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary"><AddIcon className="size-4" aria-hidden="true" />{t("signature.new")}</button>
        </header>
        <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-low">
          {signatures.map((signature) => <div key={signature.id} className={`flex flex-wrap items-center justify-between gap-gutter-md px-gutter-md py-[6px] ${signature.isDefault ? "bg-light-surface-container-highest/50" : ""}`}>
            <div className="flex min-w-0 flex-wrap items-center gap-gutter-sm"><span className={`font-body text-title-sm ${signature.isDefault ? "text-light-primary" : "text-light-on-surface"}`}>{signature.name}</span>{signature.isDefault && <span className="rounded-full bg-light-secondary-container px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-secondary-container">{t("settings.signatureDefaultBadge")}</span>}<span className="font-mono text-mono-sm text-light-on-surface-variant">{signature.isDefault ? t("settings.signatureDefaultAddress") : t("settings.signatureAliasAddress")}</span></div>
            <div className="flex flex-wrap items-center gap-gutter-xs">{!signature.isDefault && <button type="button" onClick={() => { onEdit(signature); onDefault(true); }} className="min-h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm text-light-primary">{t("settings.signatureMakeDefault")}</button>}<button type="button" onClick={() => onEdit(signature)} className="min-h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm">{t("rules.edit")}</button><button type="button" onClick={() => onDelete(signature.id)} className="min-h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm font-label text-label-sm text-light-error">{t("settings.signatureDelete")}</button></div>
          </div>)}
        </div>
        <form onSubmit={onSave} className="flex flex-col gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg">
          <div className="grid gap-gutter-md desk:grid-cols-2">
            <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">{t("signature.name")}<input value={name} onChange={(event) => onName(event.target.value)} className="h-8 min-h-0 rounded border border-light-outline-variant px-gutter-md font-body text-body-md" /></label>
            <label className="flex flex-col gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">{t("signature.assignAddress")}<Select className="!h-8 !min-h-0 !py-0 !leading-5" disabled><option>{t("settings.signatureAddressPrimary")}</option><option>{t("settings.signatureAddressAlias")}</option></Select></label>
          </div>
          <div className="grid min-w-0 gap-gutter-md desk:grid-cols-2">
            <div className="flex min-w-0 flex-col overflow-hidden rounded border border-light-outline-variant">
              <div className="flex items-center gap-gutter-xs border-b border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs">{toolbar.map(([icon, key, command]) => { const Glyph = composeIcons[icon]; return <button type="button" key={icon} aria-label={t(key)} title={t(key)} onClick={() => { editorRef.current?.focus(); document.execCommand(command); if (editorRef.current) { onHtml(editorRef.current.innerHTML); onContent(editorRef.current.innerText); } }} className="inline-flex size-8 items-center justify-center rounded hover:bg-light-surface-container"><Glyph className="size-4" aria-hidden="true" /></button>; })}</div>
              <div ref={editorRef} aria-label={t("settings.signatureContent")} contentEditable suppressContentEditableWarning className="min-h-[108px] p-gutter-md font-body text-body-sm text-light-on-surface focus:outline-none" onInput={(event) => { onHtml(event.currentTarget.innerHTML); onContent(event.currentTarget.innerText); }} dangerouslySetInnerHTML={{ __html: editorHtml }} />
            </div>
            <div className="flex min-w-0 flex-col overflow-hidden rounded border border-light-outline-variant bg-light-surface-container-low">
              <div className="flex items-center justify-between border-b border-light-outline-variant px-gutter-md py-gutter-xs"><span className="font-label text-label-sm text-light-on-surface-variant">{t("signature.preview")}</span><span className="inline-flex items-center gap-1 font-label text-label-sm text-light-secondary"><CheckIcon className="size-4" aria-hidden="true" />{t("settings.signatureSanitized")}</span></div>
              <div className="min-h-[108px] p-gutter-md font-body text-body-sm text-light-on-surface" dangerouslySetInnerHTML={{ __html: editorHtml }} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">{(!isDefault || editingId) && <Switch checked={isDefault} onChange={onDefault} label={t("signature.setDefault")} />}<button type="submit" className="min-h-8 rounded bg-light-primary-container px-gutter-lg py-gutter-xs font-label text-label-md text-light-on-primary">{editingId ? t("settings.signatureSaveChanges") : t("settings.signatureSave")}</button></div>
        </form>
      </section>
    </div>
  </main>;
}
