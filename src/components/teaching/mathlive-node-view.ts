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
const activeEquations = new WeakMap<Editor, HTMLElement>();

export function mathTemplateSource(pattern: string, bodySlot = 0, selected = false) {
  return pattern.replace(/%(\d+)%/g, (_, slot: string) =>
    selected && Number(slot) === bodySlot ? "#0" : "\\placeholder{}",
  );
}

/** Route palette actions to this editor's equation, never to another rich field. */
export function insertMathAtSelection(editor: Editor, pattern: string, bodySlot = 0) {
  if (!editor.isEditable || editor.isDestroyed) return;
  let target = activeEquations.get(editor);
  const selection = editor.state.selection;
  if (
    !target &&
    selection instanceof NodeSelection &&
    ["inlineMath", "blockMath"].includes(selection.node.type.name)
  ) {
    const dom = editor.view.nodeDOM(selection.from);
    if (dom instanceof HTMLElement) target = dom;
  }
  if (target) {
    target.dispatchEvent(
      new CustomEvent("dos-math-insert", { detail: { pattern, bodySlot } }),
    );
    return;
  }
  const latex = mathTemplateSource(pattern);
  // Replace the actual selection in a single transaction; do not refocus Tiptap
  // before resolving the insertion point or split an active MathLive expression.
  const from = selection.from;
  const tr = editor.state.tr.replaceSelectionWith(
    editor.schema.nodes.inlineMath.create({ latex }),
  );
  const position = tr.mapping.map(from, -1);
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, position)));
  requestAnimationFrame(() => {
    if (editor.isDestroyed || !editor.isEditable) return;
    const dom = editor.view.nodeDOM(position);
    if (dom instanceof HTMLElement)
      dom.dispatchEvent(
        new CustomEvent("dos-math-slot", { detail: { initial: true, bodySlot } }),
      );
  });
}

export function moveMathPlaceholder(editor: Editor, backward = false) {
  if (!editor.isEditable) return;
  activeEquations
    .get(editor)
    ?.dispatchEvent(new CustomEvent("dos-math-slot", { detail: { backward } }));
}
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
  let activation = 0;
  let navigatingSlots = false;
  let slotBoundary = false;
  let mathSelection: MathfieldElement["selection"] | null = null;
  function rememberSelection() {
    if (field) mathSelection = structuredClone(field.selection);
  }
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
    rememberSelection();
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
    activation++;
    if (activeEquations.get(editor) === dom) activeEquations.delete(editor);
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
    if (active && field) {
      field.focus();
      if (mathSelection) field.selection = mathSelection;
      return;
    }
    const currentActivation = ++activation;
    active = true;
    activeEquations.set(editor, dom);
    enterAtEnd = backward;
    dom.classList.add("is-editing");
    try {
      const sdk = await loadMathLive();
      if (destroyed || !active || currentActivation !== activation) return;
      if (!field) {
        field = new sdk.MathfieldElement();
        field.className = "dos-math-field";
        field.setAttribute("aria-label", "Edit equation");
        field.mathVirtualKeyboardPolicy = "auto";
        field.smartFence = true;
        field.addEventListener("input", sync);
        field.addEventListener("selection-change", rememberSelection);
        field.addEventListener("move-out", (event) => {
          event.preventDefault();
          if (navigatingSlots) {
            slotBoundary = true;
            return;
          }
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
          // Palette pointer actions can briefly move focus to body while MathLive
          // restores its internal input. Keep the equation through that transition.
          queueMicrotask(() => {
            if (
              field &&
              !field.hasFocus() &&
              document.activeElement !== document.body &&
              !document.activeElement?.closest(".ML__keyboard, [data-math-tools]")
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
      rememberSelection();
      activeEquations.set(editor, dom);
    } catch {
      if (currentActivation !== activation || destroyed) return;
      if (activeEquations.get(editor) === dom) activeEquations.delete(editor);
      active = false;
      dom.classList.remove("is-editing");
      display.hidden = false;
      dom.setAttribute(
        "aria-label",
        "Equation editor could not load. Try selecting the equation again.",
      );
    }
  }
  dom.addEventListener("dos-math-insert", (event) => {
    const { pattern, bodySlot } = (
      event as CustomEvent<{ pattern: string; bodySlot: number }>
    ).detail;
    void start().then(() => {
      if (!field || !active || destroyed || !editor.isEditable) return;
      if (mathSelection) field.selection = mathSelection;
      const selected = field.getValue(field.selection, "latex");
      const wrap = Boolean(selected && !selected.includes("\\placeholder"));
      field.insert(mathTemplateSource(pattern, bodySlot, wrap), {
        format: "latex",
        insertionMode: "replaceSelection",
        selectionMode: "placeholder",
        focus: true,
        feedback: false,
      });
      if (!wrap)
        for (let i = 0; i < bodySlot; i++) field.executeCommand("moveToNextPlaceholder");
      sync();
    });
  });
  dom.addEventListener("dos-math-slot", (event) => {
    const {
      initial,
      bodySlot = 0,
      backward = false,
    } = (
      event as CustomEvent<{ initial?: boolean; bodySlot?: number; backward?: boolean }>
    ).detail;
    void start().then(() => {
      if (!field || !active || destroyed || !editor.isEditable) return;
      if (initial) field.position = 0;
      navigatingSlots = true;
      try {
        for (let i = 0; i < (initial ? bodySlot + 1 : 1); i++) {
          slotBoundary = false;
          const command = backward
            ? "moveToPreviousPlaceholder"
            : "moveToNextPlaceholder";
          field.executeCommand(command);
          if (slotBoundary) {
            field.position = backward ? -1 : 0;
            field.executeCommand(command);
          }
        }
      } finally {
        navigatingSlots = false;
      }
      rememberSelection();
    });
  });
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
      // Attribute updates reselect this atom while MathLive handles input.
      // Refocusing/restoring here would overwrite the in-flight math selection.
      if (!active) void start();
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
      if (activeEquations.get(editor) === dom) activeEquations.delete(editor);
      activation++;
      destroyed = true;
      active = false;
      field?.remove();
    },
  };
}
