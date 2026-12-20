import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InboxLayout } from "../components/mail/InboxLayout";

describe("InboxLayout", () => {
  it("drives its list grid track from the configured list width", () => {
    render(<InboxLayout listWidth={560}><div>list</div><div>splitter</div><div>reader</div></InboxLayout>);
    const layout = screen.getByTestId("inbox-layout");
    expect(layout.style.getPropertyValue("--list-width")).toBe("560px");
    expect(layout.className).toContain("grid-cols-[minmax(0,var(--list-width))_4px_minmax(0,1fr)]");
  });
});
