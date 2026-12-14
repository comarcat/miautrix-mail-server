import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { sanitizeEmailHtml } from './mail/sanitizeEmailHtml';

interface SanitizedMessageBodyProps {
  htmlContent: string;
  allowRemoteImagesDefault?: boolean;
  remoteImagesDisabled?: boolean;
}

export const SanitizedMessageBody: React.FC<SanitizedMessageBodyProps> = ({
  htmlContent,
  allowRemoteImagesDefault = false,
  remoteImagesDisabled = false,
}) => {
  const { t } = useI18n();
  const [allowRemoteImages, setAllowRemoteImages] = useState(allowRemoteImagesDefault && !remoteImagesDisabled);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const cleanHtml = useMemo(() => sanitizeEmailHtml(htmlContent, allowRemoteImages), [htmlContent, allowRemoteImages]);
  const csp = allowRemoteImages
    ? "default-src 'none'; img-src data: cid: https: http:; style-src 'unsafe-inline'"
    : "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>html,body{margin:0;padding:0;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${cleanHtml}</body></html>`;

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
    <div className="sanitized-message-container">
      <div className="sanitization-banner">
        <span>{t('mail.remoteImagesBlocked')}</span>
        {!allowRemoteImages && !remoteImagesDisabled ? (
          <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => setAllowRemoteImages(true)}>
            {t('mail.loadRemoteImages')}
          </button>
        ) : allowRemoteImages ? (
          <span style={{ fontSize: '12px', color: 'var(--neutral-success-txt)' }}>{t('mail.remoteImagesEnabled')}</span>
        ) : null}
      </div>
      <iframe
        ref={iframeRef}
        title="Email message body"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcDoc}
        onLoad={handleFrameLoad}
        data-testid="sanitized-email-body"
        style={{ display: 'block', width: '100%', border: 0, minHeight: '1px' }}
      />
    </div>
  );
};
