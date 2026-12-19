import { CalendarDays, ContactRound, Inbox, Mail, MailPlus, Menu, Moon, Search, Settings2, Sun, Download, ChevronDown, LogOut, Send, FileText, Archive, ShieldAlert, Trash2, Flag, MailOpen, X } from "lucide-react";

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
