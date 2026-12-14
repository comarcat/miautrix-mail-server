import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "../components/ui";

function mountDialog(onClose: () => void) {
  return render(
    <Dialog
      open
      title="Confirm action"
      onClose={onClose}
      initialFocus="first-control"
    >
      <button>First action</button>
      <button>Last action</button>
    </Dialog>,
  );
}

describe("Dialog", () => {
  it("moves focus into the dialog, wraps tab focus, closes on Escape, and restores focus", () => {
    const onClose = vi.fn();
    render(<button>Return focus target</button>);
    screen.getByRole("button", { name: "Return focus target" }).focus();
    const view = mountDialog(onClose);
    const first = screen.getByRole("button", { name: "Close" });
    const last = screen.getByRole("button", { name: "Last action" });
    expect(first).toHaveFocus();

    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(first).toHaveFocus();
    first.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
    view.unmount();
    expect(
      screen.getByRole("button", { name: "Return focus target" }),
    ).toHaveFocus();
  });
});
