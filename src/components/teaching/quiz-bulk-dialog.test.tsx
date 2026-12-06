import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuizBulkDialog } from "./quiz-bulk-dialog";
import { bulkExamples } from "@/lib/quizzes/bulk-guide";
afterEach(cleanup);
function setup() {
  const onAdd = vi.fn();
  render(<QuizBulkDialog open onOpenChange={vi.fn()} onAdd={onAdd} />);
  return onAdd;
}
describe("bulk formatter dialog", () => {
  it("keeps help compact, previews a batch, and appends valid questions", () => {
    const onAdd = setup();
    expect(screen.queryByRole("button", { name: "Copy AI instructions" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use example" }));
    expect(
      screen.getByRole("region", { name: "Bulk question preview" }).textContent,
    ).toContain("Abuja");
    fireEvent.click(screen.getByRole("button", { name: "Add 2 questions" }));
    expect(onAdd.mock.calls[0][0]).toHaveLength(2);
    expect(onAdd.mock.calls[0][0][0].clientKey).not.toBe(
      onAdd.mock.calls[0][0][1].clientKey,
    );
  });
  it("blocks the entire batch on errors and preserves the input", () => {
    setup();
    const text = "1. [gap]\nAnswer: $sqrt(x)$";
    fireEvent.change(screen.getByLabelText("Questions", { exact: true }), {
      target: { value: text },
    });
    expect(screen.getByRole("alert").textContent).toContain("plain text");
    expect(
      screen.getByRole("button", { name: "Add 0 questions" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      (screen.getByLabelText("Questions", { exact: true }) as HTMLTextAreaElement).value,
    ).toBe(text);
  });
  it("provides a selectable copy fallback when clipboard access fails", async () => {
    setup();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Formatting guide" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy AI instructions" }));
    expect(
      ((await screen.findByLabelText("AI instructions")) as HTMLTextAreaElement).value,
    ).toContain('unit(9.8, "m/s^2")');
  });
  it("paginates the preview without dropping imported questions", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Questions", { exact: true }), {
      target: {
        value: Array(6).fill(bulkExamples.fill_in_gap.split("\n\n")[0]).join("\n\n"),
      },
    });
    const preview = screen.getByRole("region", { name: "Bulk question preview" });
    expect(within(preview).getAllByRole("article")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Next preview page" }));
    expect(within(preview).getAllByRole("article")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Add 6 questions" }).hasAttribute("disabled"),
    ).toBe(false);
  });
});
