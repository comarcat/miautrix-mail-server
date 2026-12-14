import type { ReactNode, RefObject } from 'react';
interface Props { editorRef: RefObject<HTMLDivElement | null>; wrapRef: RefObject<HTMLDivElement | null>; plainMode: boolean; placeholder: string; initialHtml: string; onInput: () => void; onContextMenu: (event: React.MouseEvent<HTMLDivElement>) => void; children?: ReactNode; }
export function ComposeEditor({ editorRef, wrapRef, plainMode, placeholder, initialHtml, onInput, onContextMenu, children }: Props) {
  return <div className="compose-editor-wrap" ref={wrapRef}>
    <div
      ref={(element) => {
        editorRef.current = element;
        if (element && !element.dataset.initialized) {
          element.innerHTML = initialHtml;
          element.dataset.initialized = 'true';
        }
      }}
      className="compose-body"
      contentEditable={!plainMode}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      data-placeholder={placeholder}
      onInput={onInput}
      onContextMenu={onContextMenu}
    />
    {children}
  </div>;
}
