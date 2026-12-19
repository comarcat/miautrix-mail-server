import { CalendarDays, ContactRound, Inbox, Mail, MailPlus, Menu, Moon, Search, Settings2, Sun, Download, ChevronDown, LogOut, Send, FileText, Archive, ShieldAlert, Trash2, Flag, MailOpen, X, ArrowLeft, Save, Paperclip, Bold, Italic, Underline, List, ListOrdered, Link, Image, Upload, ShieldCheck, Smartphone, Filter, PenLine, ChevronRight, GripVertical, Folder, Check, Settings, Pencil, FolderOpen, FolderPlus, LockKeyhole, ListFilter, Plus, Eye, EyeOff, Zap, Layers, LogIn, KeyRound, CloudOff, Bell, RefreshCw, Wrench, Share } from "lucide-react";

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
  verified_user: ShieldCheck, devices: Smartphone, filter_alt: Filter, draw: PenLine,
  chevron_right: ChevronRight, chevron_left: ArrowLeft, drag_indicator: GripVertical,
  folder: Folder, check: Check, settings: Settings, edit: Pencil,
  visibility: Eye, visibilityOff: EyeOff, verified: ShieldCheck, bolt: Zap, layers: Layers,
  login: LogIn, key: KeyRound, cloudOff: CloudOff, notifications: Bell, smartphone: Smartphone,
  refresh: RefreshCw, maintenance: Wrench, add: Plus, share: Share,
} as const;

export const composeIcons = {
  arrow_back: ArrowLeft, close: X, delete: Trash2, save: Save, send: Send, contacts: ContactRound, add: Plus,
  format_bold: Bold, format_italic: Italic, format_underlined: Underline, format_list_bulleted: List,
  format_list_numbered: ListOrdered, link: Link, image: Image, attach_file: Paperclip, notes: FileText,
  upload_file: Upload, picture_as_pdf: FileText,
} as const;

export const settingsIcons = {
  archive: Archive, chevronRight: ChevronRight, folder: Folder, folderOpen: FolderOpen,
  folderPlus: FolderPlus, inbox: Inbox, lock: LockKeyhole, pencil: Pencil, save: Save,
  send: Send, trash: Trash2, close: X, flag: Flag, listFilter: ListFilter,
  penLine: PenLine, settings: Settings2, shieldCheck: ShieldCheck, smartphone: Smartphone,
  check: Check,
} as const;
