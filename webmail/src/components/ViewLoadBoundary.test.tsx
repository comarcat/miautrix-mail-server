import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n";
import { ViewLoadBoundary } from "./ViewLoadBoundary";

describe("ViewLoadBoundary", () => {
  it("keeps the shell visible and offers reload after a lazy view fails offline", async () => {
    const failingView = React.lazy(() => Promise.reject(new Error("chunk unavailable")));
    const FailingView = failingView;
    const reload = vi.fn();

    const tree = (online: boolean) => (
      <I18nProvider>
        <nav aria-label="Main navigation">Main navigation</nav>
        <ViewLoadBoundary online={online} onRetry={reload}>
          <React.Suspense fallback={<div role="status">Loading view</div>}>
            <FailingView />
          </React.Suspense>
        </ViewLoadBoundary>
      </I18nProvider>
    );

    const { rerender } = render(tree(false));

    expect(await screen.findByRole("alert")).toHaveTextContent("This view could not load.");
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Retry when online" });
    expect(retry).toBeDisabled();

    rerender(tree(true));
    fireEvent.click(screen.getByRole("button", { name: "Retry when online" }));
    expect(reload).toHaveBeenCalledOnce();
  });
});
