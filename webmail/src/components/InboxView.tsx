import React from "react";
import { MailPlus } from "lucide-react";

import type { InboxViewProps } from "./mail/types";
import { InboxToolbar } from "./mail/InboxToolbar";
import { MessageList } from "./mail/MessageList";
import { InboxMessageRows } from "./mail/InboxMessageRows";
import { InboxMessageListControls } from "./mail/InboxMessageListControls";
import { InboxFoldersSidebar } from "./mail/InboxFoldersSidebar";
import { BulkMoveDialog } from "./mail/BulkMoveDialog";
import { ReadingPane } from "./mail/ReadingPane";
import { InboxLayout } from "./mail/InboxLayout";
import { LIST_WIDTH_DEFAULT, LIST_WIDTH_MIN, maxListWidth } from "./mail/helpers";
import { useInboxController } from "./mail/useInboxController";
import { InboxActionMenus } from "./mail/InboxActionMenus";

export const InboxView: React.FC<InboxViewProps> = (props) => {
  const controller = useInboxController(props);
  const hideFoldersSidebar = props.hideFoldersSidebar ?? false;
  const {
    mailboxes, sharedMailboxGroups, onComposeClick,
    onOpenRulesClick, onReplyMessage, onReplyAllMessage,
    onForwardMessage, onEditDraft, currentFolderId, currentMailboxId, onMarkRead,
    onArchiveSelected, onJunkSelected, onMoveMessage,
    onCreateFolder, onMoveFolder, onRenameFolder, folderError,
    canManagePersonalFolders,
    canWriteCurrentMailbox,
    quotaUsedBytes, quotaBytes,
    t, searchQuery, setSearchQuery, folderDrawerOpen,
    setFolderDrawerOpen, mobileReadingOpen, setMobileReadingOpen, bulkMoveOpen,
    setBulkMoveOpen, page, selectedMessageId, setSelectedMessageId,
    setContextMenu, groupByFlag, setGroupByFlag,
    showInfoDialog, longPressTimer,
    suppressNextRowClick, listWidth, setListWidth, isResizingList,
    selectedIds, setSelectedIds, clearSelection, toggleSelectAllVisible,
    handleCheckboxClick, filteredMessages, currentFolder,
    unreadCount, groupedMessages,
    handleResizerPointerDown, handleResizerPointerMove,
    handleResizerPointerUp, handleResizerKeyDown,
    allVisibleSelected, handleBulkMarkRead, handleBulkMove,
    moveDisplayedToFolder, requestToolbarDelete, openFlagMenu,
    isLoadingDetail, displayedMessage,
    refreshMessages, changeFolder, deleteFolderWithConfirm, handlePrint,
  } = controller;
  return (
    <div
      className={`webmail-layout ${isResizingList ? "is-resizing-col" : ""}`}
    >
      <InboxToolbar
        onComposeClick={onComposeClick}
        onRefreshMessages={refreshMessages}
        onOpenRulesClick={onOpenRulesClick}
        canWriteCurrentMailbox={canWriteCurrentMailbox}
        selectedIds={selectedIds}
        displayedMessage={displayedMessage}
        onArchiveSelected={onArchiveSelected}
        onJunkSelected={onJunkSelected}
        onMoveDisplayed={moveDisplayedToFolder}
        onMarkDisplayedRead={onMarkRead}
        onRequestDelete={requestToolbarDelete}
        openFlagMenu={openFlagMenu}
        handlePrint={handlePrint}
      />
      {/* 3-Column Layout: Folders Sidebar -> Message List -> Reading Pane */}
      <InboxLayout className={mobileReadingOpen ? "is-mobile-reading" : ""}>
        {/* Left Sidebar */}
        {!hideFoldersSidebar && <InboxFoldersSidebar
          mailboxes={mailboxes}
          sharedMailboxGroups={sharedMailboxGroups}
          currentMailboxId={currentMailboxId}
          currentFolderId={currentFolderId}
          canWriteCurrentMailbox={canWriteCurrentMailbox}
          canManagePersonalFolders={canManagePersonalFolders}
          className={folderDrawerOpen ? "is-mobile-open" : ""}
          folderError={folderError}
          quotaUsedBytes={quotaUsedBytes}
          quotaBytes={quotaBytes}
          onSelectFolder={changeFolder}
          onMoveMessage={onMoveMessage}
          onMoveFolder={onMoveFolder}
          onCreateFolder={onCreateFolder}
          onRenameFolder={onRenameFolder}
          onDeleteFolderWithConfirm={deleteFolderWithConfirm}
          showInfoDialog={showInfoDialog}
        />}
        {!hideFoldersSidebar && folderDrawerOpen && <button type="button" className="wm-folder-drawer-scrim" aria-label={t("mail.closeFolders")} onClick={() => setFolderDrawerOpen(false)} />}

        {/* Center Message List */}
        <MessageList style={{ width: listWidth, flex: `0 0 ${listWidth}px` }}>
          <InboxMessageListControls
            folderTitle={currentFolder?.name ?? t("nav.mail")}
            unreadCount={unreadCount}
            folderDrawerOpen={folderDrawerOpen}
            onToggleFolders={() => setFolderDrawerOpen((open) => !open)}
            groupByFlag={groupByFlag}
            onToggleGroupByFlag={() => setGroupByFlag((value) => !value)}
            allVisibleSelected={allVisibleSelected}
            onToggleSelectAll={toggleSelectAllVisible}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedIds={selectedIds}
            canWrite={canWriteCurrentMailbox}
            onArchive={() => void Promise.all(selectedIds.map((id) => onArchiveSelected(id))).then(clearSelection)}
            onMarkReadMany={handleBulkMarkRead}
            onMove={() => setBulkMoveOpen(true)}
            onFlag={() => openFlagMenu(selectedIds)}
            onDelete={requestToolbarDelete}
            onClearSelection={clearSelection}
          />
          <div style={{ flex: 1, overflowY: "auto" }} role="list">
            {page.error && <div role="alert" className="wm-state-error">{t("mail.messagesLoadError")} <button type="button" onClick={() => void page.reload()}>{t("common.retry")}</button></div>}
            {page.loading && filteredMessages.length === 0 ? (
              <div role="status" className="wm-state-loading">{t("mail.loadingMessages")}</div>
            ) : filteredMessages.length === 0 ? (
              <div
                style={{
                  padding: "24px",
                  textAlign: "center",
                  color: "var(--neutral-body)",
                }}
              >
                {t("mail.noMessages")}
              </div>
            ) : (
              <InboxMessageRows
                groupedMessages={groupedMessages}
                filteredMessages={filteredMessages}
                selectedIds={selectedIds}
                setSelectedIds={setSelectedIds}
                selectedMessageId={selectedMessageId}
                setSelectedMessageId={setSelectedMessageId}
                setMobileReadingOpen={setMobileReadingOpen}
                setContextMenu={setContextMenu}
                longPressTimer={longPressTimer}
                suppressNextRowClick={suppressNextRowClick}
                canWriteCurrentMailbox={canWriteCurrentMailbox}
                mailboxes={mailboxes}
                sharedMailboxGroups={sharedMailboxGroups}
                onEditDraft={onEditDraft}
                onMarkRead={onMarkRead}
                handleCheckboxClick={handleCheckboxClick}
                searchQuery={searchQuery}
              />            )}
                        {page.hasMore && <div className="wm-load-more"><button type="button" className="btn btn-secondary" onClick={() => void page.loadMore()} disabled={page.loadingMore}>{page.loadingMore ? t("mail.loadingMore") : t("mail.loadMore")}</button></div>}
          </div>
        </MessageList>

        {/* Splitter: drag to resize the message list column. */}
        <div
          className="wm-col-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label={t("mail.resizeMessageList")}
          aria-valuenow={listWidth}
          aria-valuemin={LIST_WIDTH_MIN}
          aria-valuemax={maxListWidth()}
          tabIndex={0}
          title={t("mail.resizeMessageListHint")}
          onPointerDown={handleResizerPointerDown}
          onPointerMove={handleResizerPointerMove}
          onPointerUp={handleResizerPointerUp}
          onPointerCancel={handleResizerPointerUp}
          onDoubleClick={() => setListWidth(LIST_WIDTH_DEFAULT)}
          onKeyDown={handleResizerKeyDown}
        />

        {/* Right Reading Pane */}
        <ReadingPane
          displayedMessage={displayedMessage}
          isLoadingDetail={isLoadingDetail}
          onReplyMessage={onReplyMessage}
          onReplyAllMessage={onReplyAllMessage}
          onForwardMessage={onForwardMessage}
          onMobileBack={() => setMobileReadingOpen(false)}
          canWrite={canWriteCurrentMailbox}
        />
      </InboxLayout>

      <button type="button" className="wm-mobile-compose" onClick={onComposeClick} disabled={!canWriteCurrentMailbox}>
        <MailPlus aria-hidden="true" size={18} />{t("nav.newMessage")}
      </button>

      {bulkMoveOpen && <BulkMoveDialog folders={mailboxes} currentFolderId={currentFolderId} canWrite={canWriteCurrentMailbox} onMove={handleBulkMove} onClose={() => setBulkMoveOpen(false)} />}

      <InboxActionMenus model={controller} />
    </div>
  );
};

