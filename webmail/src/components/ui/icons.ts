import { CalendarDays, ContactRound, Inbox, Mail, MailPlus, Menu, Moon, Search, Settings2, Sun, Download, ChevronDown, LogOut, Send, FileText, Archive, ShieldAlert, Trash2, Flag, MailOpen, X, MailCheck, MoveRight, Printer, PenSquare, Paperclip, Star, ChevronLeft, ChevronRight, Folder, Reply, ReplyAll, Forward, FileImage, Eye, RefreshCw, WifiOff, ArrowLeft } from "lucide-react";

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
} as const;

/** Shared icon table for the mail workspace. */
export const mailIcons = {
  archive: Archive, flag: Flag, markRead: MailCheck, move: MoveRight, print: Printer,
  compose: PenSquare, paperclip: Paperclip, star: Star, previous: ChevronLeft,
  next: ChevronRight, folder: Folder, reply: Reply, replyAll: ReplyAll,
  forward: Forward, fileImage: FileImage, fileText: FileText, preview: Eye,
  refresh: RefreshCw, offline: WifiOff, delete: Trash2, junk: ShieldAlert,
  search: Search, menu: Menu, close: X, check: MailOpen, settings: Settings2,
  download: Download, inbox: Inbox,
  back: ArrowLeft,
} as const;
