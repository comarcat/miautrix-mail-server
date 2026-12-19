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
  const canvasBackground = darkTheme ? "#102034" : "#ffffff";
  const canvasText = darkTheme ? "#d3e4fe" : "#0b1c30";
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>html,body{margin:0;padding:0;overflow-wrap:anywhere;background-color:${canvasBackground};color:${canvasText};font:15px/23px Manrope,sans-serif}p{margin:0 0 12px}img{max-width:100%;height:auto}</style></head><body>${cleanHtml}</body></html>`;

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
    <div className="font-body text-body-lg">
      <div className="flex min-h-[42px] items-center justify-between gap-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">
        <div className="flex min-w-0 items-center gap-gutter-sm"><icons.fileImage className="shrink-0" size={18}/><span>{t('mail.remoteImagesBlocked')}</span></div>
        {!allowRemoteImages && !remoteImagesDisabled ? (
          <div className="flex shrink-0 items-center gap-gutter-sm"><button type="button" className="font-label text-label-sm text-light-primary hover:underline dark:text-dark-primary" onClick={() => setAllowRemoteImages(true)}>{t('mail.loadRemoteImages')}</button><span aria-hidden="true">·</span><button type="button" className="font-label text-label-sm text-light-secondary hover:underline dark:text-dark-secondary" onClick={() => setAllowRemoteImages(true)}>{t('mail.trustSenderImages')}</button></div>
        ) : allowRemoteImages ? (
          <span style={{ fontSize: '12px', color: 'var(--neutral-success-txt)' }}>{t('mail.remoteImagesEnabled')}</span>
        ) : null}
      </div>
      {beforeBody && <div className="mt-4 flex flex-col gap-4">{beforeBody}</div>}
      <iframe
        ref={iframeRef}
        title="Email message body"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcDoc}
        onLoad={handleFrameLoad}
        data-testid="sanitized-email-body"
        className={beforeBody ? "mt-gutter-lg" : undefined}
        style={{ display: 'block', width: '100%', border: 0, minHeight: '1px' }}
      />
    </div>
  );
};
