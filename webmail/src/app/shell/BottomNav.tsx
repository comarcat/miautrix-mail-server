import { shellIcons as icons } from "../../components/ui/icons";
import { useI18n } from "../../i18n";
import type { ShellTab } from "./TopBar";

const items = [
  { id: "inbox", key: "nav.mail", icon: icons.mail },
  { id: "contacts", key: "nav.contacts", icon: icons.contacts },
  { id: "calendar", key: "nav.calendar", icon: icons.calendar_month },
  { id: "rules", key: "nav.settings", icon: icons.tune },
] as const;

const navClassName = [
  "fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-4",
  "border-t border-light-outline-variant bg-light-surface-container-lowest",
  "dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest desk:hidden",
].join(" ");

const composeClassName = [
  "fixed bottom-20 right-gutter-lg z-30 inline-flex items-center gap-gutter-sm",
  "rounded-lg bg-light-secondary px-gutter-lg py-gutter-md font-label",
  "text-label-lg text-light-on-secondary shadow-lg transition-opacity",
  "duration-state-change hover:opacity-90 dark:bg-dark-secondary",
  "dark:text-dark-on-secondary desk:hidden",
].join(" ");

export function BottomNav({
  activeTab,
  onNavigate,
  onCompose,
  showCompose,
}: {
  activeTab: ShellTab;
  onNavigate: (tab: ShellTab) => void;
  onCompose: () => void;
  showCompose: boolean;
}) {
  const { t } = useI18n();
  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className={navClassName}
      >
        {items.map(({ id, key, icon: Icon }) => {
          const active =
            activeTab === id || (id === "inbox" && activeTab === "compose");
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(id)}
              className={[
                "flex flex-col items-center justify-center gap-gutter-xs",
                "font-label text-label-sm",
                active
                  ? "text-light-primary dark:text-dark-primary"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant",
              ].join(" ")}
            >
              <Icon size={20} />
              <span>{t(key)}</span>
            </button>
          );
        })}
      </nav>
      {showCompose && <button
        type="button"
        aria-label={t("compose.composeShort")}
        onClick={onCompose}
        className={composeClassName}
      >
        <icons.edit_square size={20} />
        <span>{t("compose.composeShort")}</span>
      </button>}
    </>
  );
}
