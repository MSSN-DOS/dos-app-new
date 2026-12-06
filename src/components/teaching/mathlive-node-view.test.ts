import { Editor } from "@tiptap/react";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { richTextExtensions } from "./rich-text-extensions";
import {
  enterAdjacentMath,
  mathExitPosition,
  insertMathAtSelection,
  moveMathPlaceholder,
  mathTemplateSource,
} from "./mathlive-node-view";
import { sanitizeRichText } from "@/lib/sanitize";
import { renderRichText } from "@/lib/rich-text";

vi.mock("mathlive", () => {
  class MathfieldElement extends HTMLElement {
    value = "";
    position = 0;
    selection = { ranges: [[0, 0]], direction: "forward" };
    getValue() {
      return "";
    }
    insert = vi.fn((latex: string) => {
      this.value = latex;
    });
    executeCommand = vi.fn();
    mathVirtualKeyboardPolicy = "manual";
    set menuItems(_items: unknown[]) {
      if (!this.isConnected) throw new Error("Mathfield not mounted");
    }
    smartFence = true;
    static fontsDirectory: string | null = "";
    static soundsDirectory: string | null = "";
    setValue(value: string) {
      this.value = value;
    }
    hasFocus() {
      return document.activeElement === this;
    }
    constructor() {
      super();
      this.tabIndex = 0;
    }
  }
  customElements.define("test-math-field", MathfieldElement);
  return { MathfieldElement };
});
beforeAll(() => {
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => [],
  });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => new DOMRect(),
  });
});
let editor: Editor;
afterEach(() => {
  editor?.destroy();
  document.body.replaceChildren();
});
function setup(latex = "\\frac{a}{b}") {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element,
    extensions: richTextExtensions(),
    content: `<p>Before <span data-type="inline-math" data-latex="${latex}"></span> after</p>`,
  });
  let position = -1;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "inlineMath") position = pos;
  });
  return position;
}
describe("inline formula editing and cursor navigation", () => {
  it("enters from either side and places the math cursor at the matching boundary", async () => {
    const position = setup();
    editor.commands.setTextSelection(position + 1);
    expect(enterAdjacentMath(editor, true)).toBe(true);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      position: number;
    };
    expect(field.position).toBe(-1);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });
  it("persists edits as LaTeX and returns the caret to text on arrow-out", async () => {
    const position = setup();
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      value: string;
    };
    field.value = "\\sqrt{x}";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    expect(editor.state.doc.nodeAt(position)?.attrs.latex).toBe("\\sqrt{x}");
    const out = new CustomEvent("move-out", {
      detail: { direction: "forward" },
      cancelable: true,
    });
    field.dispatchEvent(out);
    expect(out.defaultPrevented).toBe(true);
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.from).toBe(position + 1);
    const stored = sanitizeRichText(editor.getHTML());
    expect(stored).toContain('data-latex="\\sqrt{x}"');
    expect(stored).not.toContain("math-field");
    expect(renderRichText(stored)).toContain("katex");
  });
  it("preserves chemistry source through save, reload and rendering", () => {
    setup("\\ce{2H2 + O2 -> 2H2O}");
    const stored = sanitizeRichText(editor.getHTML());
    editor.commands.setContent(stored);
    expect(editor.getHTML()).toContain("\\ce{2H2 + O2 -> 2H2O}");
    expect(renderRichText(stored)).toContain("katex");
  });
  it("creates a text caret after a final display equation", async () => {
    setup();
    editor.commands.setContent('<div data-type="block-math" data-latex="x^2"></div>');
    editor.commands.setNodeSelection(0);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement;
    field.dispatchEvent(
      new CustomEvent("move-out", { detail: { direction: "forward" }, cancelable: true }),
    );
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.doc.lastChild?.type.name).toBe("paragraph");
  });
  it("leaves ordinary text arrow handling untouched", () => {
    setup();
    editor.commands.setTextSelection(2);
    expect(enterAdjacentMath(editor, false)).toBe(false);
    expect(mathExitPosition(5, 1, true)).toBe(5);
    expect(mathExitPosition(5, 1, false)).toBe(6);
  });
});

describe("template routing into the active equation", () => {
  it("inserts into one existing node and stores the updated LaTeX", async () => {
    const position = setup("\\int_{x}^{y}{x}\\,dx");
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      insert: ReturnType<typeof vi.fn>;
      value: string;
    };
    insertMathAtSelection(editor, "{%0%}^{%1%}");
    await waitFor(() =>
      expect(field.insert).toHaveBeenCalledWith(
        "{\\placeholder{}}^{\\placeholder{}}",
        expect.objectContaining({ selectionMode: "placeholder" }),
      ),
    );
    expect(document.querySelectorAll(".dos-math-node")).toHaveLength(1);
    field.value = "\\int_{x}^{y}{x^{x}}\\,dx";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    const stored = sanitizeRichText(editor.getHTML());
    editor.commands.setContent(stored);
    expect(editor.getHTML()).toContain("x^{x}");
    expect(renderRichText(stored)).toContain("katex");
  });
  it("replaces a text selection with a single equation without losing surrounding text", async () => {
    setup();
    editor.commands.setContent("<p>Before selected after</p>");
    editor.commands.setTextSelection({ from: 8, to: 16 });
    insertMathAtSelection(editor, "\\sqrt{%0%}");
    expect(editor.state.doc.textContent).toBe("Before  after");
    expect(document.querySelectorAll(".dos-math-node")).toHaveLength(1);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
  });
  it("does not redirect a different editor's templates to the active equation", async () => {
    const position = setup();
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const other = new Editor({
      extensions: richTextExtensions(),
      content: "<p>Option</p>",
    });
    try {
      insertMathAtSelection(other, "\\sqrt{%0%}");
      expect(other.getHTML()).toContain('data-latex="\\sqrt{\\placeholder{}}"');
      expect(editor.getHTML()).toContain('data-latex="\\frac{a}{b}"');
    } finally {
      other.destroy();
    }
  });
  it("routes slot navigation locally and blocks late inserts when locked", async () => {
    const position = setup();
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      executeCommand: ReturnType<typeof vi.fn>;
      insert: ReturnType<typeof vi.fn>;
    };
    moveMathPlaceholder(editor);
    await waitFor(() =>
      expect(field.executeCommand).toHaveBeenCalledWith("moveToNextPlaceholder"),
    );
    editor.setEditable(false);
    insertMathAtSelection(editor, "\\sqrt{%0%}");
    expect(field.insert).not.toHaveBeenCalled();
  });
  it("cycles empty-slot controls without exiting the equation at a boundary", async () => {
    const position = setup();
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      position: number;
      executeCommand: ReturnType<typeof vi.fn>;
    };
    field.executeCommand.mockImplementationOnce(() => {
      field.dispatchEvent(
        new CustomEvent("move-out", {
          detail: { direction: "forward" },
          cancelable: true,
        }),
      );
    });
    moveMathPlaceholder(editor);
    await waitFor(() => expect(field.executeCommand).toHaveBeenCalledTimes(2));
    expect(field.position).toBe(0);
    expect(field.hidden).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });
  it("keeps the active equation during a transient body focus transition", async () => {
    const position = setup();
    editor.commands.setTextSelection(position);
    enterAdjacentMath(editor, false);
    await waitFor(() => expect(document.querySelector("test-math-field")).not.toBeNull());
    const field = document.querySelector("test-math-field") as HTMLElement & {
      insert: ReturnType<typeof vi.fn>;
    };
    field.blur();
    await Promise.resolve();
    insertMathAtSelection(editor, "\\sqrt{%0%}");
    await waitFor(() => expect(field.insert).toHaveBeenCalled());
    expect(document.querySelectorAll(".dos-math-node")).toHaveLength(1);
    expect(field.hidden).toBe(false);
  });
  it("wraps the selected expression in the correct template slot", () => {
    expect(mathTemplateSource("\\int_{%0%}^{%1%}{%2%}d%3%", 2, true)).toBe(
      "\\int_{\\placeholder{}}^{\\placeholder{}}{#0}d\\placeholder{}",
    );
  });
});
