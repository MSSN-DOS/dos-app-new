import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { RichTextEditor } from "./rich-text-editor";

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
    readOnly = false;
    mathVirtualKeyboardPolicy = "manual";
    menuItems = [];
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
  customElements.define("controlled-math-field", MathfieldElement);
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
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, "mathVirtualKeyboard");
});
const source = '<p>Value <span data-type="inline-math" data-latex="x^2"></span></p>';
function ControlledEditor() {
  const [value, setValue] = useState(source);
  const [revision, setRevision] = useState(0);
  const [locked, setLocked] = useState(false);
  return (
    <>
      <button onClick={() => setRevision(revision + 1)}>Save response {revision}</button>
      <button onClick={() => setLocked(true)}>Lock</button>
      <output data-testid="stored">{value}</output>
      <RichTextEditor
        id="controlled-question"
        label="Question"
        value={value}
        onChange={setValue}
        clickToEdit={false}
        readOnly={locked}
      />
    </>
  );
}
async function activeField() {
  await waitFor(() => expect(document.querySelector(".dos-math-node")).not.toBeNull());
  fireEvent.click(document.querySelector(".dos-math-node")!);
  await waitFor(() =>
    expect(document.querySelector("controlled-math-field")).not.toBeNull(),
  );
  return document.querySelector("controlled-math-field") as HTMLElement & {
    value: string;
    position: number;
    readOnly: boolean;
  };
}
describe("controlled editor persistence and locking", () => {
  it("keeps an active formula and caret through parent echoes and autosave rerenders", async () => {
    render(<ControlledEditor />);
    const field = await activeField();
    field.position = 3;
    field.value = "x^{23}";
    act(() => {
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await waitFor(() =>
      expect(screen.getByTestId("stored").textContent).toContain('data-latex="x^{23}"'),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save response 0" }));
    expect(document.querySelector("controlled-math-field")).toBe(field);
    expect(field.hidden).toBe(false);
    expect(field.position).toBe(3);
    expect(field.value).toBe("x^{23}");
  });
  it("locks an already active MathLive field and ignores late input", async () => {
    render(<ControlledEditor />);
    const field = await activeField();
    fireEvent.click(screen.getByRole("button", { name: "Lock" }));
    await waitFor(() => expect(field.hidden).toBe(true));
    expect(field.readOnly).toBe(true);
    field.value = "changed after locking";
    act(() => {
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(screen.getByTestId("stored").textContent).toContain('data-latex="x^2"');
    expect(screen.getByTestId("stored").textContent).not.toContain(
      "changed after locking",
    );
  });
  it("keeps the mobile keyboard inside fullscreen and Escape returns to text first", async () => {
    const keyboard = { container: null as HTMLElement | null, hide: vi.fn() };
    Object.defineProperty(window, "mathVirtualKeyboard", {
      configurable: true,
      value: keyboard,
    });
    render(<ControlledEditor />);
    await waitFor(() => expect(document.querySelector(".dos-math-node")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Edit in fullscreen" }));
    const dialog = screen.getByRole("dialog");
    const field = await activeField();
    expect(dialog.contains(field)).toBe(true);
    expect(keyboard.container).toBe(dialog);
    fireEvent.keyDown(field, { key: "Escape" });
    expect(field.hidden).toBe(true);
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(keyboard.container).toBeNull();
    expect(keyboard.hide).toHaveBeenCalled();
  });
  it("applies externally restored gap answers even when question HTML is unchanged", async () => {
    const changed = vi.fn();
    const props = {
      id: "gap-question",
      label: "Question",
      value: "<p>Value [gap]</p>",
      onChange: changed,
      clickToEdit: false,
    };
    const { rerender } = render(<RichTextEditor {...props} gapAnswers={["one"]} />);
    await waitFor(() =>
      expect(screen.getByLabelText("Accepted gap answer")).toHaveValue("one"),
    );
    changed.mockClear();
    rerender(<RichTextEditor {...props} gapAnswers={["two"]} />);
    await waitFor(() =>
      expect(screen.getByLabelText("Accepted gap answer")).toHaveValue("two"),
    );
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("minimal editor toolbar", () => {
  it("exposes only the nine approved actions and opens maths without inserting a formula", async () => {
    render(
      <RichTextEditor
        id="minimal"
        label="Question"
        value="<p>Question text</p>"
        onChange={vi.fn()}
        clickToEdit={false}
      />,
    );
    const bar = screen.getByRole("group", { name: "Question formatting" });
    expect(
      within(bar)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Bold",
      "Italic",
      "Underline",
      "Numbered list",
      "Bullet list",
      "Blockquote",
      "Math and science",
      "Insert image",
      "Edit in fullscreen",
    ]);
    expect(screen.queryByRole("tab", { name: /^math$/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Math and science" }));
    expect(screen.getByRole("tab", { name: /^math$/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.querySelector(".dos-math-node")).toBeNull();
    expect(screen.getByRole("button", { name: "Math and science" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("button", { name: /^Fraction$/ })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /^symbols$/ }));
    expect(
      screen.getByRole("tabpanel").querySelectorAll("button").length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: /^chemistry$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Math and science" }));
    fireEvent.click(screen.getByRole("button", { name: "Math and science" }));
    expect(screen.getByRole("tab", { name: /^math$/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

describe("equation palette integration", () => {
  it("creates and focuses a formula from a text-only controlled question", async () => {
    function Question() {
      const [value, setValue] = useState("<p>Evaluate </p>");
      return (
        <RichTextEditor
          id="new-formula"
          label="Question"
          value={value}
          onChange={setValue}
          clickToEdit={false}
        />
      );
    }
    render(<Question />);
    await screen.findByRole("textbox", { name: "Question" });
    fireEvent.click(screen.getByRole("button", { name: "Math and science" }));
    fireEvent.click(screen.getByRole("button", { name: "Insert Integral template" }));
    await waitFor(() =>
      expect(document.querySelector("controlled-math-field")).not.toBeNull(),
    );
    expect(document.querySelectorAll(".dos-math-node")).toHaveLength(1);
    expect((document.querySelector("controlled-math-field") as HTMLElement).hidden).toBe(
      false,
    );
  });
  it("adds the next template to the active equation without a second inline atom", async () => {
    render(<ControlledEditor />);
    const field = (await activeField()) as Awaited<ReturnType<typeof activeField>> & {
      insert: ReturnType<typeof vi.fn>;
    };
    fireEvent.click(screen.getByRole("button", { name: "Math and science" }));
    fireEvent.click(screen.getByRole("button", { name: "Insert Fraction template" }));
    await waitFor(() => expect(field.insert).toHaveBeenCalled());
    expect(document.querySelectorAll(".dos-math-node")).toHaveLength(1);
  });
});

describe("function maths in normal option editors", () => {
  it("pastes fractions and units as editable equation atoms", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        id="option-function"
        label="Option A"
        value="<p></p>"
        onChange={onChange}
        clickToEdit={false}
      />,
    );
    const field = await screen.findByRole("textbox", { name: "Option A" });
    fireEvent.paste(field, {
      clipboardData: {
        items: [],
        getData: () => 'Value $frac(1,2)$ and $unit(9.8,"m/s^2")$',
      },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const html = onChange.mock.calls.at(-1)?.[0];
    expect(html).toContain('data-latex="\\frac{1}{2}"');
    expect(html).toContain("\\mathrm{m/s^2}");
    expect(field.querySelectorAll(".dos-math-node")).toHaveLength(2);
  });
  it("preserves malformed pasted text and explains the syntax error", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        id="bad-function"
        label="Option B"
        value="<p></p>"
        onChange={onChange}
        clickToEdit={false}
      />,
    );
    const field = await screen.findByRole("textbox", { name: "Option B" });
    fireEvent.paste(field, {
      clipboardData: { items: [], getData: () => "$frac(1)$ <script>" },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.calls.at(-1)?.[0]).toContain("$frac(1)$ &lt;script&gt;");
    expect(screen.getByRole("alert").textContent).toContain("2 arguments");
  });
});

describe("normal editor blur formatting", () => {
  it("formats typed fractions, roots, powers and chemistry when leaving an option", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        id="typed-option"
        label="Option typed"
        value={'<p>$pow(x, 2)$ $sqrt(x)$ $root(3,x)$ $chem("H2O")$</p>'}
        onChange={onChange}
        clickToEdit={false}
      />,
    );
    const field = await screen.findByRole("textbox", { name: "Option typed" });
    fireEvent.focus(field);
    fireEvent.blur(field, { relatedTarget: document.body });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const html = onChange.mock.calls.at(-1)?.[0];
    expect(html).toContain('data-latex="{x}^{2}"');
    expect(html).toContain("\\sqrt{x}");
    expect(html).toContain("\\sqrt[3]{x}");
    expect(html).toContain("\\ce{H2O}");
  });
});
