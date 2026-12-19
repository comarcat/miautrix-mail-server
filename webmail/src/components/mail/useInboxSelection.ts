import { useState } from "react";
import type { MouseEvent } from "react";
import type { EmailMessage } from "../../types";

export function useInboxSelection(messages: EmailMessage[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem("miautrix_webmail_mock_selected_ids") ?? "[]") as string[]; }
    catch { return []; }
  });
  const [selectionAnchor, setSelectionAnchor] = useState(-1);

  const clearSelection = () => {
    setSelectedIds([]);
    setSelectionAnchor(-1);
  };

  const toggleSelectAll = () => {
    const allSelected = messages.length > 0 && messages.every((message) => selectedIds.includes(message.id));
    setSelectedIds(allSelected ? [] : messages.map((message) => message.id));
    setSelectionAnchor(-1);
  };

  const handleCheckboxClick = (index: number, id: string, event: MouseEvent) => {
    event.stopPropagation();
    if (event.shiftKey && selectionAnchor >= 0) {
      const start = Math.min(selectionAnchor, index);
      const end = Math.max(selectionAnchor, index);
      const range = messages.slice(start, end + 1).map((message) => message.id);
      setSelectedIds((ids) => Array.from(new Set([...ids, ...range])));
      return;
    }
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id]);
    setSelectionAnchor(index);
  };

  return { selectedIds, setSelectedIds, selectionAnchor, clearSelection, toggleSelectAll, handleCheckboxClick };
}
