import type { Editor } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";
import type { Mark } from "@tiptap/pm/model";
import { functionMathToLatex } from "@/lib/quizzes/function-math";

/** Replace explicit expressions in one undoable transaction; leave other markup intact. */
export function formatFunctionExpressions(editor: Editor): number {
  if (editor.isDestroyed || !editor.isEditable) return 0;
  const replacements: {
    from: number;
    to: number;
    latex: string;
    marks: readonly Mark[];
  }[] = [];
  editor.state.doc.descendants((node, position) => {
    if (!node.isTextblock || node.type.spec.code) return;
    let text = "",
      start = 0;
    const flush = () => {
      for (let i = 0; i < text.length; i++) {
        if (text[i] === "\\" && text[i + 1] === "$") {
          i++;
          continue;
        }
        if (text[i] !== "$") continue;
        const end = text.indexOf("$", i + 1);
        if (end === -1)
          throw new Error("Close every expression with $; use \\$ for currency");
        replacements.push({
          from: start + i,
          to: start + end + 1,
          latex: functionMathToLatex(text.slice(i + 1, end)),
          marks: editor.state.doc.resolve(start + i).marks(),
        });
        i = end;
      }
      text = "";
    };
    node.forEach((child, offset) => {
      // Do not convert existing equations, gaps, images, hard breaks or code.
      if (child.isText && !child.marks.some((mark) => mark.type.name === "code")) {
        if (!text) start = position + 1 + offset;
        text += child.text;
      } else flush();
    });
    flush();
    return false;
  });
  if (!replacements.length) return 0;
  const tr = editor.state.tr;
  for (const replacement of replacements.reverse()) {
    tr.replaceWith(
      replacement.from,
      replacement.to,
      editor.schema.nodes.inlineMath.create(
        { latex: replacement.latex },
        null,
        replacement.marks,
      ),
    );
  }
  editor.view.dispatch(closeHistory(tr));
  return replacements.length;
}
