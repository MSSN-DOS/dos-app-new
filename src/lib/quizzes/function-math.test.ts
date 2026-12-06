import { describe, expect, it } from "vitest";
import { functionMathToLatex, functionTextToHtml } from "./function-math";
import { sanitizeRichText } from "@/lib/sanitize";
import { renderRichText } from "@/lib/rich-text";

describe("function notation", () => {
  it.each([
    ["frac(a+b, a+c)", "\\frac{a+b}{a+c}"],
    ["int(0, 1, frac(sqrt(x), 2), x)", "\\int_{0}^{1} \\frac{\\sqrt{x}}{2}\\,dx"],
    ["diff(pow(x, 2), x)", "\\frac{d}{dx}\\left({x}^{2}\\right)"],
    ['unit(9.8, "m/s^2")', "9.8\\,\\mathrm{m/s^2}"],
    ['unit(1, "kg*m/s^2")', "1\\,\\mathrm{kg\\cdot m/s^2}"],
    ["root(3, pow(x, 2))", "\\sqrt[3]{{x}^{2}}"],
    ["x^2 + sin(pi)", "x^{2}+\\sin\\left(\\pi \\right)"],
  ])("converts %s", (source, latex) => expect(functionMathToLatex(source)).toBe(latex));
  it.each([
    "frac(a)",
    "sqrt(x",
    "int(0,1,x,dx)",
    "diff(x, xy)",
    "unknown(x)",
    'unit(3, "m/\\href")',
    "x^(2+1)",
    "x)",
    "frac(,x)",
    "",
    "\\href{x}{y}",
  ])("rejects invalid %s", (source) =>
    expect(() => functionMathToLatex(source)).toThrow(),
  );
  it("bounds depth, source and expanded output", () => {
    expect(() => functionMathToLatex("sqrt(".repeat(26) + "x" + ")".repeat(26))).toThrow(
      /24/,
    );
    expect(() => functionMathToLatex("x".repeat(2049))).toThrow(/2,048/);
    expect(() => functionMathToLatex("sqrt(x)+".repeat(240) + "x")).toThrow(/2,048/);
  });
  it("preserves surrounding escaped prose and portable editable atoms through rendering", () => {
    const html = `<p>${functionTextToHtml('Cost \\$5 <script> and $frac(1, 2)$\nThen $unit(2, "m/s")$.')}</p>`;
    expect(html).toContain("Cost $5 &lt;script&gt;");
    expect(html).toContain(
      '<span data-type="inline-math" data-latex="\\frac{1}{2}"></span>',
    );
    expect(sanitizeRichText(html)).toContain('data-latex="\\frac{1}{2}"');
    expect(renderRichText(html)).toContain('class="katex"');
    expect(renderRichText(html)).not.toContain("<script>");
    expect(() => functionTextToHtml("$sqrt(x)")).toThrow(/Close/);
  });
});

describe("chemistry function notation", () => {
  it.each([
    ['chem("H2SO4")', "\\ce{H2SO4}"],
    ['chem("Ca(OH)2")', "\\ce{Ca(OH)2}"],
    ['chem("SO4^2-")', "\\ce{SO4^2-}"],
    ['reaction("2 H2 + O2", "2 H2O")', "\\ce{2 H2 + O2 -> 2 H2O}"],
    ['equilibrium("N2 + 3 H2", "2 NH3")', "\\ce{N2 + 3 H2 <=> 2 NH3}"],
    ["isotope(14, 6, C)", "{}_{6}^{14}\\mathrm{C}"],
    ['frac(chem("H2O"), 2)', "\\frac{\\ce{H2O}}{2}"],
  ])("renders %s", (source, latex) => {
    expect(functionMathToLatex(source)).toBe(latex);
    expect(renderRichText(`<p>${functionTextToHtml(`$${source}$`)}</p>`)).toContain(
      'class="katex"',
    );
  });
  it.each([
    "chem(H2O)",
    'chem("\\\\href{x}{y}")',
    'chem("H2O}")',
    'chem("")',
    'reaction("H2", "")',
    "isotope(6, 14, C)",
    "isotope(14, 6, carbon)",
    "isotope(14.5,6,C)",
  ])("rejects malformed or unsafe %s", (source) =>
    expect(() => functionMathToLatex(source)).toThrow(),
  );
});
