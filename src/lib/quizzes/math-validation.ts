import katex from "katex";
import "katex/contrib/mhchem";
import { sanitizeRichText } from "@/lib/sanitize";
import {
  decodeScienceAttribute,
  scienceTemplateValues,
  scienceTemplates,
} from "./science-templates";

/** Shared by publish schemas; drafts deliberately retain unfinished formulas. */
export function richTextMathIssue(html: string): string | null {
  const clean = sanitizeRichText(html);
  for (const node of clean.matchAll(
    /<(?:span|div) data-type="(?:inline|block)-math"[^>]*>/g,
  )) {
    const latex = decodeScienceAttribute(
      node[0].match(/data-latex="([^"]*)"/)?.[1] ?? "",
    );
    if (latex.length > 2048)
      return "Keep each equation under 2,048 characters before publishing";
    if (!latex.trim() || /\\placeholder\b/.test(latex))
      return "Complete every equation placeholder before publishing";
    const id = node[0].match(/data-science-template="([^"]*)"/)?.[1];
    if (id) {
      const template = scienceTemplates.find((entry) => entry.id === id);
      const values = scienceTemplateValues(
        node[0].match(/data-science-values="([^"]*)"/)?.[1] ?? "",
      );
      if (
        template &&
        (!values || template.slots.some((_, index) => !values[index]?.trim()))
      )
        return "Complete every equation placeholder before publishing";
    }
    try {
      katex.renderToString(latex, {
        throwOnError: true,
        trust: false,
        maxExpand: 1000,
        maxSize: 20,
      });
    } catch {
      return "Check the equation syntax before publishing";
    }
  }
  return null;
}
