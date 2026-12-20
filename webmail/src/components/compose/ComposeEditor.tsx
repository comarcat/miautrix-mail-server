import type { ReactNode, RefObject } from 'react';
interface Props { editorRef: RefObject<HTMLDivElement | null>; wrapRef: RefObject<HTMLDivElement | null>; plainMode: boolean; placeholder: string; initialHtml: string; onInput: () => void; onContextMenu: (event: React.MouseEvent<HTMLDivElement>) => void; children?: ReactNode; }
export function ComposeEditor({ editorRef, wrapRef, plainMode, placeholder, initialHtml, onInput, onContextMenu, children }: Props) {
  return <div className="relative flex-1 min-h-[240px] desk:min-h-[280px] p-gutter-lg desk:p-gutter-xl overflow-auto" ref={wrapRef}>
    <div
      ref={(element) => {
        editorRef.current = element;
        if (element && !element.dataset.initialized) {
          element.innerHTML = initialHtml;
          element.dataset.initialized = 'true';
        }
      }}
      className="min-h-[260px] flex flex-col gap-gutter-md outline-none bg-transparent font-body text-body-lg text-light-on-surface dark:text-dark-on-surface"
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
