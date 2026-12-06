import { Editor } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import { richTextExtensions } from "./rich-text-extensions";
import { formatFunctionExpressions } from "./format-function-expressions";
import { renderRichText } from "@/lib/rich-text";
describe("typed notation on blur", () => {
  it("preserves lists, marks, prose and existing atoms with one undo", () => {
    const editor = new Editor({
      extensions: richTextExtensions(),
      content:
        '<ol><li><p><strong>Before $frac(</strong>1,2)$ after <span data-type="inline-math" data-latex="x^2"></span></p></li></ol><p>$unit(9.8, "m/s^2")$</p>',
    });
    try {
      expect(formatFunctionExpressions(editor)).toBe(2);
      expect(editor.getHTML()).toContain("<ol>");
      expect(editor.getHTML()).toContain("<strong>Before ");
      expect(editor.getHTML()).toContain('data-latex="\\frac{1}{2}"');
      expect(editor.getHTML()).toContain('data-latex="x^2"');
      expect(editor.getHTML()).toContain("\\mathrm{m/s^2}");
      expect(formatFunctionExpressions(editor)).toBe(0);
      expect(renderRichText(editor.getHTML())).toContain('class="katex"');
      editor.commands.undo();
      expect(editor.state.doc.textContent).toContain("$frac(1,2)$");
    } finally {
      editor.destroy();
    }
  });
  it("undoes formatting separately from the preceding typing", () => {
    const editor = new Editor({ extensions: richTextExtensions(), content: "<p></p>" });
    try {
      editor.commands.insertContent("$sqrt(x)$");
      expect(formatFunctionExpressions(editor)).toBe(1);
      editor.commands.undo();
      expect(editor.state.doc.textContent).toBe("$sqrt(x)$");
    } finally {
      editor.destroy();
    }
  });
  it("leaves all text untouched if any expression is invalid", () => {
    const editor = new Editor({
      extensions: richTextExtensions(),
      content: "<p>$pow(x,2)$ and $frac(1)$</p>",
    });
    try {
      const original = editor.getHTML();
      expect(() => formatFunctionExpressions(editor)).toThrow(/2 arguments/);
      expect(editor.getHTML()).toBe(original);
    } finally {
      editor.destroy();
    }
  });
  it("skips code, escaped dollars and read-only documents", () => {
    const editor = new Editor({
      extensions: richTextExtensions(),
      content:
        "<p>Cost \\$5 <code>$sqrt(x)$</code></p><pre><code>$pow(x,2)$</code></pre>",
    });
    try {
      expect(formatFunctionExpressions(editor)).toBe(0);
      editor.commands.setContent("<p>$sqrt(x)$</p>");
      editor.setEditable(false);
      expect(formatFunctionExpressions(editor)).toBe(0);
      expect(editor.state.doc.textContent).toBe("$sqrt(x)$");
    } finally {
      editor.destroy();
    }
  });
});
