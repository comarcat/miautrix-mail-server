import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
export function Button({ variant='primary', className='', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary'|'secondary'|'ghost'|'destructive' }) { return <button className={`ui-button ui-${variant} ${className}`} {...props}/>; }
export function IconButton(props: ButtonHTMLAttributes<HTMLButtonElement>) { return <button {...props} className={`ui-icon-button ${props.className ?? ''}`} />; }
export function TextField(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} className={`ui-field ${props.className ?? ''}`} />; }
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} className={`ui-field ${props.className ?? ''}`} />; }
export function Checkbox(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} type="checkbox" className={`ui-checkbox ${props.className ?? ''}`} />; }
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean)=>void; label: string }) { return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`ui-switch ${checked?'on':''}`} onClick={()=>onChange(!checked)}><span/></button>; }
export function Chip({ children }: {children:ReactNode}) { return <span className="ui-chip">{children}</span>; }
export function Badge({ children }: {children:ReactNode}) { return <span className="ui-badge">{children}</span>; }
export function Dialog({ open, title, onClose, children }: { open:boolean; title:string; onClose:()=>void; children:ReactNode }) {
 const ref=useRef<HTMLElement>(null); const id=useRef(`dialog-${Math.random().toString(36).slice(2)}`);
 useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null;ref.current?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();if(e.key==='Tab'&&ref.current){const nodes=[...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')];if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus()}},[open,onClose]);
 if(!open)return null;return createPortal(<div className="ui-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id.current} className="ui-dialog"><h2 id={id.current}>{title}</h2>{children}</section></div>,document.body);
}
export function BottomSheet({ open, title, onClose, children }: {open:boolean;title:string;onClose:()=>void;children:ReactNode}) { return <Dialog open={open} title={title} onClose={onClose}><div className="ui-bottom-sheet">{children}</div></Dialog>; }
export function Toast({ children, onClose }: {children:ReactNode;onClose?:()=>void}) { return <div role="status" className="ui-toast">{children}{onClose&&<button aria-label="Close" onClick={onClose}>×</button>}</div>; }
export function Banner({ children, tone='info' }: {children:ReactNode;tone?:'info'|'error'|'success'}) { return <div role={tone==='error'?'alert':'status'} className={`ui-banner ${tone}`}>{children}</div>; }
export function EmptyState({ children }: {children:ReactNode}) { return <div className="ui-empty">{children}</div>; }
export function Skeleton({ className='' }: {className?:string}) { return <div aria-hidden="true" className={`ui-skeleton ${className}`}/>; }
export function ErrorState({ onRetry, children }: {onRetry:()=>void;children?:ReactNode}) { return <div role="alert" className="ui-error">{children??'Something went wrong'} <Button onClick={onRetry}>Reintentar</Button></div>; }
export function Spinner() { return <span role="status" aria-label="Loading" className="ui-spinner"/>; }
