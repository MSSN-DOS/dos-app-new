import type { Editor, NodeViewRendererProps } from "@tiptap/react";
import { NodeSelection, TextSelection, Selection } from "@tiptap/pm/state";
import type { NodeView } from "@tiptap/pm/view";
import type { MathfieldElement } from "mathlive";
import katex from "katex";
import "katex/contrib/mhchem";
import "mathlive/fonts.css";
import "./mathlive.css";

let loaded: Promise<typeof import("mathlive")> | undefined;
let keyboardOwner: HTMLElement | null = null;
export function loadMathLive() {
  loaded ??= import("mathlive")
    .then((sdk) => {
      // Fonts are bundled by Next, never loaded from a third-party CDN.
      sdk.MathfieldElement.fontsDirectory = null;
      sdk.MathfieldElement.soundsDirectory = null;
      return sdk;
    })
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}

export function mathExitPosition(position: number, size: number, backward: boolean) {
  return backward ? position : position + size;
}

/** Move from text into an adjacent equation using the native arrow keys. */
export function enterAdjacentMath(editor: Editor, backward: boolean) {
  const { selection } = editor.state;
  if (!selection.empty || !(selection instanceof TextSelection)) return false;
  const next = backward ? selection.$from.nodeBefore : selection.$from.nodeAfter;
  if (!next || !["inlineMath", "blockMath"].includes(next.type.name)) return false;
  const position = backward ? selection.from - next.nodeSize : selection.from;
  editor.view.dispatch(
    editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, position)),
  );
  const dom = editor.view.nodeDOM(position);
  if (dom instanceof HTMLElement) {
    dom.dispatchEvent(new CustomEvent("dos-math-focus", { detail: { backward } }));
  }
  return true;
}

/** A small active MathLive field, backed by the existing portable LaTeX atom. */
export function mathLiveNodeView({
  node: initialNode,
  editor,
  getPos,
}: NodeViewRendererProps): NodeView {
  let node = initialNode;
  let field: MathfieldElement | null = null;
  let destroyed = false;
  let active = false;
  let enterAtEnd = false;
  const dom = document.createElement(node.isInline ? "span" : "div");
  dom.className = `dos-math-node ${node.isInline ? "dos-math-inline" : "dos-math-block"}`;
  dom.contentEditable = "false";
  dom.tabIndex = editor.isEditable ? 0 : -1;
  dom.setAttribute("role", "group");
  dom.setAttribute("aria-label", "Equation. Press Enter to edit.");
  const display = document.createElement("span");
  display.className = "dos-math-display";
  dom.append(display);

  function render() {
    display.innerHTML = katex.renderToString(String(node.attrs.latex ?? ""), {
      displayMode: !node.isInline,
      throwOnError: false,
      trust: false,
      maxSize: 20,
      maxExpand: 1000,
    });
  }
  render();

  function sync() {
    if (!field || destroyed || !editor.isEditable) return;
    const position = getPos();
    if (typeof position !== "number") return;
    const latex = field.value;
    if (latex !== node.attrs.latex) {
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, latex }),
      );
    }
  }
  function releaseKeyboardContainer() {
    if (keyboardOwner === dom) {
      if (window.mathVirtualKeyboard) window.mathVirtualKeyboard.container = null;
      keyboardOwner = null;
    }
  }
  function end() {
    if (!active) return;
    sync();
    active = false;
    releaseKeyboardContainer();
    dom.classList.remove("is-editing");
    if (field) field.hidden = true;
    display.hidden = false;
    render();
  }
  function exit(backward: boolean) {
    const position = getPos();
    if (typeof position !== "number") return;
    end();
    window.mathVirtualKeyboard?.hide();
    const target = mathExitPosition(position, node.nodeSize, backward);
    const tr = editor.state.tr;
    const atDocumentEdge = backward ? target === 0 : target === tr.doc.content.size;
    if (!node.isInline && atDocumentEdge) {
      // A final display equation still needs somewhere for the text caret to go.
      tr.insert(target, editor.schema.nodes.paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, target + 1));
    } else {
      tr.setSelection(Selection.near(tr.doc.resolve(target), backward ? -1 : 1));
    }
    editor.view.dispatch(tr.scrollIntoView());
    editor.view.focus();
  }
  async function start(backward = false) {
    if (!editor.isEditable || destroyed) return;
    active = true;
    enterAtEnd = backward;
    dom.classList.add("is-editing");
    try {
      const sdk = await loadMathLive();
      if (destroyed || !active) return;
      if (!field) {
        field = new sdk.MathfieldElement();
        field.className = "dos-math-field";
        field.setAttribute("aria-label", "Edit equation");
        field.mathVirtualKeyboardPolicy = "auto";
        field.smartFence = true;
        field.addEventListener("input", sync);
        field.addEventListener("move-out", (event) => {
          event.preventDefault();
          const direction = event.detail.direction;
          exit(direction === "backward" || direction === "upward");
        });
        field.addEventListener("keydown", (event) => {
          if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
            event.preventDefault();
            event.stopPropagation();
            exit(false);
          }
        });
        field.addEventListener("focusout", () => {
          // Keep the field mounted while its virtual keyboard is being used.
          queueMicrotask(() => {
            if (
              field &&
              !field.hasFocus() &&
              !document.activeElement?.closest(".ML__keyboard")
            )
              end();
          });
        });
        dom.append(field);
        // MathLive exposes menuItems only after connectedCallback mounts the field.
        field.menuItems = [];
      }
      // Keep mobile keyboard interactions inside an expanded editor's focus trap.
      if (window.mathVirtualKeyboard) {
        keyboardOwner = dom;
        window.mathVirtualKeyboard.container =
          dom.closest<HTMLElement>('[role="dialog"]') ?? document.body;
      }
      field.setValue(String(node.attrs.latex ?? ""), { silenceNotifications: true });
      display.hidden = true;
      field.hidden = false;
      field.focus();
      field.position = enterAtEnd ? -1 : 0;
    } catch {
      active = false;
      dom.classList.remove("is-editing");
      display.hidden = false;
      dom.setAttribute(
        "aria-label",
        "Equation editor could not load. Try selecting the equation again.",
      );
    }
  }
  dom.addEventListener("dos-math-focus", (event) => {
    void start((event as CustomEvent<{ backward: boolean }>).detail.backward);
  });
  dom.addEventListener("click", () => {
    if (!active) void start();
  });
  dom.addEventListener("keydown", (event) => {
    if (!active && ["Enter", " "].includes((event as KeyboardEvent).key)) {
      event.preventDefault();
      void start();
    }
  });
  function updateEditableState() {
    const editable = editor.isEditable;
    dom.tabIndex = editable ? 0 : -1;
    dom.setAttribute(
      "aria-label",
      editable ? "Equation. Press Enter to edit." : "Equation",
    );
    if (field) field.readOnly = !editable;
    if (!editable && active) {
      if (keyboardOwner === dom) window.mathVirtualKeyboard?.hide();
      end();
    }
  }
  editor.on("update", updateEditableState);
  return {
    dom,
    stopEvent: (event) => active || event.type === "click",
    ignoreMutation: () => true,
    selectNode: () => {
      dom.classList.add("is-selected");
      void start();
    },
    deselectNode: () => {
      dom.classList.remove("is-selected");
    },
    update(updated) {
      if (updated.type !== node.type) return false;
      node = updated;
      dom.tabIndex = editor.isEditable ? 0 : -1;
      if (field && field.value !== String(node.attrs.latex)) {
        field.setValue(String(node.attrs.latex ?? ""), { silenceNotifications: true });
      }
      if (!active) render();
      return true;
    },
    destroy() {
      editor.off("update", updateEditableState);
      releaseKeyboardContainer();
      destroyed = true;
      active = false;
      field?.remove();
    },
  };
}
