import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { sanitizeEmailHtml } from './mail/sanitizeEmailHtml';
import { mailIcons as icons } from './ui/icons';

interface SanitizedMessageBodyProps {
  htmlContent: string;
  allowRemoteImagesDefault?: boolean;
  remoteImagesDisabled?: boolean;
  beforeBody?: ReactNode;
}

export const SanitizedMessageBody: React.FC<SanitizedMessageBodyProps> = ({
  htmlContent,
  allowRemoteImagesDefault = false,
  remoteImagesDisabled = false,
  beforeBody,
}) => {
  const { t, theme } = useI18n();
  const darkTheme = theme === "dark" || (theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true);
  const [allowRemoteImages, setAllowRemoteImages] = useState(allowRemoteImagesDefault && !remoteImagesDisabled);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const cleanHtml = useMemo(() => sanitizeEmailHtml(htmlContent, allowRemoteImages), [htmlContent, allowRemoteImages]);
  const csp = allowRemoteImages
    ? "default-src 'none'; img-src data: cid: https: http:; style-src 'unsafe-inline'"
    : "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
  const canvasBackground = darkTheme ? "#0b1c30" : "#ffffff";
  const canvasText = darkTheme ? "#f3f6fb" : "#0b1c30";
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>html,body{margin:0;padding:0;overflow-wrap:anywhere;background-color:${canvasBackground};color:${canvasText};font:15px/23px Manrope,sans-serif}p{margin:0 0 12px}img{max-width:100%;height:auto}@media(max-width:600px){html,body{font-size:14px;line-height:21px}p{margin-bottom:10px}}</style></head><body>${cleanHtml}</body></html>`;

  const handleFrameLoad = useCallback(() => {
    resizeObserverRef.current?.disconnect();
    resizeObserverRef.current = null;
    const frame = iframeRef.current;
    const doc = frame?.contentDocument;
    if (!frame || !doc) return;
    const resize = () => { frame.style.height = `${Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0)}px`; };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    resizeObserverRef.current = observer;
    observer.observe(doc.documentElement);
    if (doc.body) observer.observe(doc.body);
  }, []);

  useEffect(() => {
    return () => {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
    };
  }, [srcDoc]);

  return (
    <div className="font-body text-body-lg desk:mt-4">
      <div className="flex min-h-[36px] items-center justify-between gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-0 font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant desk:min-h-[42px] desk:gap-gutter-md desk:px-gutter-md desk:py-gutter-sm">
        <div className="flex min-w-0 items-center gap-gutter-sm"><icons.fileImage className="shrink-0" size={18}/><span className="hidden desk:inline">{t('mail.remoteImagesBlocked')}</span><span className="desk:hidden">{t('mail.remoteImagesBlockedShort')}</span></div>
        {!allowRemoteImages && !remoteImagesDisabled ? (
          <div className="flex shrink-0 items-center"><button type="button" className="whitespace-nowrap font-label text-label-sm text-light-primary hover:underline dark:text-dark-primary" onClick={() => setAllowRemoteImages(true)}>{t('mail.loadRemoteImages')}</button></div>
        ) : allowRemoteImages ? (
          <span style={{ fontSize: '12px', color: 'var(--neutral-success-txt)' }}>{t('mail.remoteImagesEnabled')}</span>
        ) : null}
      </div>
      {beforeBody && <div className="mt-3 flex flex-col gap-3 desk:mt-4 desk:gap-4">{beforeBody}</div>}
      <iframe
        ref={iframeRef}
        title="Email message body"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcDoc}
        onLoad={handleFrameLoad}
        data-testid="sanitized-email-body"
        className={`${beforeBody ? "mt-gutter-lg" : ""} ${darkTheme ? "rounded-lg border border-dark-outline-variant bg-dark-surface-container-low p-2" : ""}`}
        style={{ display: 'block', width: '100%', border: 0, minHeight: '1px' }}
      />
    </div>
  );
};
