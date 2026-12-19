import React from "react";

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
import { useEffect, useState } from "react";
import type { InboxFilter } from "./mail/InboxMessageListControls";
import { shellIcons as icons, mailIcons as mailActions } from "./ui/icons";

export const InboxView: React.FC<InboxViewProps> = (props) => {
  const controller = useInboxController(props);
  const onMobileChromeVisibilityChange = props.onMobileChromeVisibilityChange;
  const [mobileFilter, setMobileFilter] = useState<InboxFilter>("all");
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
  useEffect(() => { onMobileChromeVisibilityChange?.(mobileReadingOpen || selectedIds.length > 0); }, [mobileReadingOpen, selectedIds.length, onMobileChromeVisibilityChange]);
  const showFixtureStates = window.localStorage.getItem("miautrix_webmail_mock_state_gallery") === "1";
  if (showFixtureStates) return <div className="flex min-h-0 flex-1 flex-col gap-gutter-lg overflow-y-auto bg-light-surface p-gutter-xl dark:bg-dark-surface"><header className="border-b border-light-outline-variant pb-gutter-md dark:border-dark-outline-variant"><h1 className="font-headline text-headline-lg text-light-primary">Estados del sistema: Vacío, Carga y Error</h1><p className="font-body text-body-md text-light-on-surface-variant">Patrones canónicos para bandeja vacía, esqueletos de carga, sesión expirada y fallo de conexión.</p></header><main className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-3">
    <section className="flex flex-col items-center justify-center gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-light-secondary-container text-light-on-secondary-container"><icons.inbox size={25}/></span><div className="flex flex-col gap-gutter-xs"><span className="font-label text-label-sm text-light-secondary">Estado vacío</span><h2 className="font-headline text-title-md text-light-primary">Bandeja al día</h2><p className="font-body text-body-sm text-light-on-surface-variant">No hay mensajes sin leer en esta carpeta ni resultados pendientes.</p></div><button type="button" onClick={() => void page.reload()} className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface">Actualizar bandeja</button></section>
    <section className="flex flex-col justify-between gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl"><div><span className="font-label text-label-sm text-light-on-surface-variant">Estado de carga</span><h2 className="font-headline text-title-md text-light-primary">Sincronizando mensajes…</h2></div><div className="flex flex-col gap-gutter-md" aria-busy="true" aria-label={t("mail.loadingMessages")}>{[0,1,2].map((item) => <div key={item} className="flex flex-col gap-gutter-xs rounded bg-light-surface-container-low p-gutter-md"><div className={`h-3 rounded bg-light-surface-container-highest ${item === 0 ? "w-1/3" : item === 1 ? "w-2/5" : "w-1/4"}`}/><div className={`h-4 rounded bg-light-surface-container-high ${item === 1 ? "w-2/3" : "w-3/4"}`}/><div className="h-3 w-full rounded bg-light-surface-container"/></div>)}</div></section>
    <section className="flex flex-col items-center justify-center gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-light-error-container text-light-on-error-container"><mailActions.offline size={25}/></span><div className="flex flex-col gap-gutter-xs"><span className="font-label text-label-sm text-light-error">Estado de error</span><h2 className="font-headline text-title-md text-light-primary">Tu sesión ha expirado</h2><p className="font-body text-body-sm text-light-on-surface-variant">No pudimos renovar el token de acceso con el servidor. Tus borradores locales están a salvo. Sin conexión: se muestran los mensajes guardados en este dispositivo.</p></div><div className="flex items-center gap-gutter-sm"><button type="button" className="rounded bg-light-secondary px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-secondary">Iniciar sesión</button><button type="button" onClick={() => void page.reload()} className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface">Reintentar</button></div></section>
  </main></div>;
  return (
    <div className={`flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-light-surface font-body dark:bg-dark-surface ${isResizingList ? "select-none" : ""}`}>
      {selectedIds.length > 0 && <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-gutter-sm bg-light-primary-container px-gutter-md py-gutter-sm text-light-on-primary dark:bg-dark-primary-container dark:text-dark-primary md:hidden"><div className="flex items-center gap-gutter-sm"><button type="button" aria-label={t("common.clear")} onClick={clearSelection} className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-light-primary"><icons.close size={19}/></button><h1 className="font-headline text-title-md tabular-nums">{t("mail.selectedCount", { count: selectedIds.length })}</h1></div><button type="button" onClick={toggleSelectAllVisible} className="rounded bg-light-primary px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-primary">{t("mail.selectAll")}</button></header>}
      {/* 3-Column Layout: Folders Sidebar -> Message List -> Reading Pane */}
      <InboxLayout className={mobileReadingOpen ? "max-md:[&>aside]:hidden max-md:[&>section]:hidden" : ""}>
        {/* Left Sidebar */}
        {!hideFoldersSidebar && <InboxFoldersSidebar
          mailboxes={mailboxes}
          sharedMailboxGroups={sharedMailboxGroups}
          currentMailboxId={currentMailboxId}
          currentFolderId={currentFolderId}
          canWriteCurrentMailbox={canWriteCurrentMailbox}
          canManagePersonalFolders={canManagePersonalFolders}
          className={folderDrawerOpen ? "!fixed !inset-y-0 !left-0 !z-40 !block !w-[min(300px,84vw)] !translate-x-0 shadow-xl" : "max-md:hidden"}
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
        {!hideFoldersSidebar && folderDrawerOpen && <button type="button" className="fixed inset-0 z-30 bg-light-primary/40 md:hidden" aria-label={t("mail.closeFolders")} onClick={() => setFolderDrawerOpen(false)} />}

        {/* Center Message List */}
        <MessageList style={{ width: listWidth, flex: `0 0 ${listWidth}px` }}>
          <InboxToolbar onComposeClick={onComposeClick} onRefreshMessages={refreshMessages} onOpenRulesClick={onOpenRulesClick} canWriteCurrentMailbox={canWriteCurrentMailbox} selectedIds={selectedIds} displayedMessage={displayedMessage} allVisibleSelected={allVisibleSelected} onToggleSelectAll={toggleSelectAllVisible} onToggleGroupByFlag={() => setGroupByFlag((value) => !value)} onArchiveSelected={onArchiveSelected} onJunkSelected={onJunkSelected} onMoveDisplayed={moveDisplayedToFolder} onMarkDisplayedRead={onMarkRead} onRequestDelete={requestToolbarDelete} openFlagMenu={openFlagMenu} handlePrint={handlePrint} />
          {searchQuery.trim() && <div className="flex items-center gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-low"><icons.search size={16} className="shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant"/><span className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("mail.searchResultsCount", { count: filteredMessages.length })}</span><span className="rounded-full bg-light-surface-container-highest px-gutter-sm py-gutter-xs font-label text-label-sm text-light-primary dark:bg-dark-surface-container-highest dark:text-dark-primary">{searchQuery}</span></div>}
          <InboxMessageListControls
            folderTitle={currentFolder?.name ?? t("nav.mail")}
            unreadCount={unreadCount}
            folderDrawerOpen={folderDrawerOpen}
            onToggleFolders={() => setFolderDrawerOpen((open) => !open)}
            groupByFlag={groupByFlag}
            onToggleGroupByFlag={() => setGroupByFlag((value) => !value)}
            allVisibleSelected={allVisibleSelected}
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
            filter={mobileFilter}
            onFilterChange={setMobileFilter}
          />
          <div className="min-h-0 flex-1 overflow-y-auto" role="list">
            {page.error && <div role="alert" className="m-4 rounded-md border border-light-error bg-light-error-container p-4 text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container">{t("mail.messagesLoadError")} <button type="button" onClick={() => void page.reload()}>{t("common.retry")}</button></div>}
            {page.loading && filteredMessages.length === 0 ? (
              <div role="status" aria-label={t("mail.loadingMessages")} className="space-y-3 p-4"><span className="sr-only">{t("mail.loadingMessages")}</span>{[0,1,2,3].map((item) => <div key={item} className="flex gap-3 border-b border-light-outline-variant py-4 dark:border-dark-outline-variant"><div className="h-10 w-10 animate-pulse rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"/><div className="flex-1 space-y-2"><div className="h-3 w-2/3 animate-pulse rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"/><div className="h-3 w-5/6 animate-pulse rounded bg-light-surface-container dark:bg-dark-surface-container"/></div></div>)}</div>
            ) : filteredMessages.length === 0 ? (
              <div className="m-4 rounded-xl bg-light-surface-container-low p-8 text-center text-light-on-surface-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface-variant">{t("mail.noMessages")}</div>
            ) : (
              <InboxMessageRows
                groupedMessages={groupedMessages.map((group) => ({ ...group, items: group.items.filter((item) => mobileFilter === "all" || (mobileFilter === "unread" ? item.isUnread : mobileFilter === "attachments" ? item.hasAttachments : Boolean(item.flagColor))) })).filter((group) => group.items.length > 0)}
                filteredMessages={filteredMessages.filter((item) => mobileFilter === "all" || (mobileFilter === "unread" ? item.isUnread : mobileFilter === "attachments" ? item.hasAttachments : Boolean(item.flagColor)))}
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
                        {page.hasMore && <div className="p-4 text-center"><button type="button" className="rounded-md border border-light-outline-variant px-4 py-2 dark:border-dark-outline-variant" onClick={() => void page.loadMore()} disabled={page.loadingMore}>{page.loadingMore ? t("mail.loadingMore") : t("mail.loadMore")}</button></div>}
          </div>
        </MessageList>

        {/* Splitter: drag to resize the message list column. */}
        <div
          className="hidden w-1 cursor-col-resize bg-transparent hover:bg-light-secondary/40 md:block"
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
          mobileReadingOpen={mobileReadingOpen}
          canWrite={canWriteCurrentMailbox}
          onArchive={() => displayedMessage && onArchiveSelected(displayedMessage.id)}
          onDelete={requestToolbarDelete}
          onMoveToSpam={onJunkSelected}
        />
      </InboxLayout>

      {selectedIds.length > 0 && <nav className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 gap-gutter-xs border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest md:hidden" role="toolbar" aria-label={t("mail.bulkActions")}><button type="button" disabled={!canWriteCurrentMailbox} onClick={() => void Promise.all(selectedIds.map((id) => onArchiveSelected(id))).then(clearSelection)} className="flex flex-col items-center justify-center gap-0.5 font-label text-label-sm"><mailActions.archive size={18}/>{t("mail.archive")}</button><button type="button" disabled={!canWriteCurrentMailbox} onClick={() => setBulkMoveOpen(true)} className="flex flex-col items-center justify-center gap-0.5 rounded bg-light-secondary font-label text-label-sm text-light-on-secondary"><mailActions.move size={18}/>{t("mail.moveToFolder")}</button><button type="button" disabled={!canWriteCurrentMailbox} onClick={() => handleBulkMarkRead(true)} className="flex flex-col items-center justify-center gap-0.5 font-label text-label-sm"><mailActions.markRead size={18}/>{t("mail.markRead")}</button><button type="button" disabled={!canWriteCurrentMailbox} onClick={() => openFlagMenu(selectedIds)} className="flex flex-col items-center justify-center gap-0.5 font-label text-label-sm"><mailActions.flag size={18}/>{t("mail.flag")}</button><button type="button" disabled={!canWriteCurrentMailbox} onClick={requestToolbarDelete} className="flex flex-col items-center justify-center gap-0.5 font-label text-label-sm"><mailActions.delete size={18}/>{t("mail.delete")}</button></nav>}

      {!mobileReadingOpen && selectedIds.length === 0 && <button type="button" className="fixed bottom-20 right-4 z-20 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-light-secondary px-5 text-label-lg text-light-on-secondary shadow-lg dark:bg-dark-secondary dark:text-dark-on-secondary md:hidden disabled:opacity-50" onClick={onComposeClick} disabled={!canWriteCurrentMailbox}>
        <icons.edit_square aria-hidden="true" size={18} />{t("nav.newMessage")}
      </button>}

      {bulkMoveOpen && <BulkMoveDialog folders={mailboxes} currentFolderId={currentFolderId} canWrite={canWriteCurrentMailbox} onMove={handleBulkMove} onClose={() => setBulkMoveOpen(false)} />}

      <InboxActionMenus model={controller} />
    </div>
  );
};

