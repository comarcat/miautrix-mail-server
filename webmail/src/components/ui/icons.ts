import { CalendarDays, ContactRound, Inbox, Mail, MailPlus, Menu, Moon, Search, Settings2, Sun, Download, ChevronDown, LogOut, Send, FileText, Archive, ShieldAlert, Trash2, Flag, MailOpen, X, ArrowLeft, Save, Paperclip, Bold, Italic, Underline, List, ListOrdered, Link, Image, Upload, ShieldCheck, Folder, Smartphone, ListFilter, PenLine } from "lucide-react";

/** Single Material Symbols to lucide mapping used by the app shell. */
export const shellIcons = {
  mail: Mail,
  contacts: ContactRound,
  calendar_month: CalendarDays,
  tune: Settings2,
  search: Search,
  install_desktop: Download,
  expand_more: ChevronDown,
  dark_mode: Moon,
  light_mode: Sun,
  menu: Menu,
  edit_square: MailPlus,
  inbox: Inbox,
  drafts: FileText,
  send: Send,
  archive: Archive,
  security: ShieldAlert,
  trash: Trash2,
  logout: LogOut,
  flag: Flag,
  unread: MailOpen,
  close: X,
  verified_user: ShieldCheck,
  folder: Folder,
  devices: Smartphone,
  filter_alt: ListFilter,
  draw: PenLine,
} as const;

export const composeIcons = {
  arrow_back: ArrowLeft, close: X, delete: Trash2, save: Save, send: Send, contacts: ContactRound,
  format_bold: Bold, format_italic: Italic, format_underlined: Underline, format_list_bulleted: List,
  format_list_numbered: ListOrdered, link: Link, image: Image, attach_file: Paperclip, notes: FileText,
  upload_file: Upload, picture_as_pdf: FileText,
} as const;
