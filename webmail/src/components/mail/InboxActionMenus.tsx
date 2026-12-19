import { FLAG_COLORS } from "./helpers";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { MenusAndDialogs } from "./MenusAndDialogs";
import type { InboxControllerModel } from "./useInboxController";

export function InboxActionMenus({ model }: { model: InboxControllerModel }) {
  const {
    flagMenu, contextMenu, contextMenuRef, getContextMenuStyle, getContextMenuTop,
    applyFlag, flagLabel, t, onMarkRead, canWriteCurrentMailbox, mailboxes,
    currentFolderId, actionTargetIds, setContextMenu, selectedIds, setConfirmState,
    onDeleteMessages, onMarkReadMany, onMoveMessages, onMoveMessage, onFlagMessage,
    clearSelection, handlePrint, confirmState,
  } = model;
  return (
      <MenusAndDialogs>
        {flagMenu && (
          <div
            className="fixed z-50 max-h-[80vh] min-w-52 overflow-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-1 shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"
            role="menu"
            style={getContextMenuStyle(flagMenu.x, flagMenu.y)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {flagMenu.messageIds.length > 1
                ? t("mail.flagMenuTitle", { count: flagMenu.messageIds.length })
                : t("mail.flagMenuTitleSingle")}
            </div>
            {FLAG_COLORS.map((color) => (
              <div
                key={color}
                className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                role="menuitem"
                onClick={() => void applyFlag(color)}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    backgroundColor: `var(--flag-${color})`,
                    marginRight: "8px",
                  }}
                />
                {flagLabel(color)}
              </div>
            ))}
            <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
            <div
              className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
              role="menuitem"
              onClick={() => void applyFlag(null)}
            >
              {t("mail.clearFlag")}
            </div>
          </div>
        )}

        {contextMenu && (
          <div
            ref={contextMenuRef}
            className={`fixed z-50 max-h-[80vh] min-w-52 overflow-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-1 shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest ${getContextMenuTop(contextMenu.y) > window.innerHeight - 420 ? "bottom-0" : ""}`}
            role="menu"
            style={getContextMenuStyle(contextMenu.x, contextMenu.y)}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
              role="menuitem"
              onClick={() => {
                onMarkRead(contextMenu.messageId, true);
                setContextMenu(null);
              }}
            >
            {t("mail.openMessage")}
            </div>

            {canWriteCurrentMailbox && (
              <>
                <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

                <div
                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                  role="menuitem"
                  onClick={() => {
                    const ids = actionTargetIds(contextMenu.messageId);
                    const isRead = contextMenu.isUnread;
                    setContextMenu(null);
                    onMarkReadMany(ids, isRead);
                  }}
                >
                  {contextMenu.isUnread ? t("mail.markRead") : t("mail.markUnread")}
                  {selectedIds.length > 1 &&
                  selectedIds.includes(contextMenu.messageId)
                    ? ` (${selectedIds.length})`
                    : ""}
                </div>
              </>
            )}

            {canWriteCurrentMailbox && (
              <>
                <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

                <div className="group relative">
                  <div className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container" role="menuitem">
                    {t("mail.moveToFolder")}
                  </div>
                  <div className="absolute left-full top-0 z-50 hidden min-w-48 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-1 shadow-xl group-hover:block dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" role="menu">
                    {(() => {
                      const systemFolders = mailboxes.filter(
                        (f) => f.id !== currentFolderId && f.role !== "custom",
                      );
                      const personalFolders = mailboxes.filter(
                        (f) => f.id !== currentFolderId && f.role === "custom",
                      );

                      if (systemFolders.length + personalFolders.length === 0) {
                        return (
                          <div className="px-3 py-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {t("mail.noOtherFolders")}
                          </div>
                        );
                      }

                      return (
                        <>
                          {systemFolders.length > 0 && (
                            <>
                              <div className="px-3 py-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.system")}</div>
                              {systemFolders.map((f) => (
                                <div
                                  key={f.id}
                                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                                  role="menuitem"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const ids = actionTargetIds(
                                      contextMenu.messageId,
                                    );
                                    setContextMenu(null);
                                    if (ids.length > 1) {
                                      onMoveMessages(ids, f.id);
                                    } else {
                                      onMoveMessage(ids[0], f.id);
                                    }
                                  }}
                                >
                                  {f.name}
                                </div>
                              ))}
                            </>
                          )}

                          {personalFolders.length > 0 && (
                            <>
                              {systemFolders.length > 0 && (
                                <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
                              )}
                              <div className="px-3 py-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.personal")}</div>
                              {personalFolders.map((f) => (
                                <div
                                  key={f.id}
                                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                                  role="menuitem"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const ids = actionTargetIds(
                                      contextMenu.messageId,
                                    );
                                    setContextMenu(null);
                                    if (ids.length > 1) {
                                      onMoveMessages(ids, f.id);
                                    } else {
                                      onMoveMessage(ids[0], f.id);
                                    }
                                  }}
                                >
                                  {f.name}
                                </div>
                              ))}
                            </>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

                <div
                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                  role="menuitem"
                  onClick={() => {
                    const ids = actionTargetIds(contextMenu.messageId);
                    setContextMenu(null);
                    onDeleteMessages(ids, false);
                  }}
                >
                  {t("mail.moveToTrash")}
                </div>

                <div
                  className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container text-light-error dark:text-dark-error"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    setConfirmState({
                      title: t("mail.deletePermanently"),
                      message: t("mail.deletePermanentlyConfirm"),
                      onConfirm: () => {
                        setConfirmState(null);
                        void onDeleteMessages(
                          actionTargetIds(contextMenu.messageId),
                          true,
                        );
                      },
                    });
                  }}
                >
                  {t("mail.deletePermanently")}
                </div>

                <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

                <div className="group relative">
                  <div className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container" role="menuitem">
                    {t("mail.flag")}
                    {selectedIds.length > 1 &&
                    selectedIds.includes(contextMenu.messageId)
                      ? ` (${selectedIds.length})`
                      : ""}
                  </div>
                  <div className="absolute left-full top-0 z-50 hidden min-w-48 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-1 shadow-xl group-hover:block dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" role="menu">
                    {FLAG_COLORS.map((color) => (
                      <div
                        key={color}
                        className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                        role="menuitem"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const ids = actionTargetIds(contextMenu.messageId);
                          setContextMenu(null);
                          void Promise.all(
                            ids.map((id) => onFlagMessage(id, color)),
                          ).then(clearSelection);
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: "10px",
                            height: "10px",
                            borderRadius: "50%",
                            backgroundColor: `var(--flag-${color})`,
                            marginRight: "8px",
                          }}
                        />
                        {flagLabel(color)}
                      </div>
                    ))}
                    <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />
                    <div
                      className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
                      role="menuitem"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const ids = actionTargetIds(contextMenu.messageId);
                        setContextMenu(null);
                        void Promise.all(
                          ids.map((id) => onFlagMessage(id, null)),
                        ).then(clearSelection);
                      }}
                    >
                      {t("mail.clearFlag")}
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant" />

            <div
              className="flex min-h-10 cursor-pointer items-center rounded-md px-3 py-2 text-body-sm text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                void handlePrint();
              }}
            >
              {t("mail.print")}
            </div>
          </div>
        )}
        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title ?? ""}
          message={confirmState?.message ?? ""}
          tone={confirmState?.title === t("mail.deletePermanently") || confirmState?.title === t("mail.deleteFolder") ? "danger" : "default"}
          confirmLabel={
            confirmState?.title === t("mail.cannotMoveFolder") ||
            confirmState?.title.endsWith("failed")
              ? t("common.ok")
              : t("common.confirm")
          }
          onConfirm={() => confirmState?.onConfirm()}
          onCancel={() => setConfirmState(null)}
        />
      </MenusAndDialogs>
  );
}
