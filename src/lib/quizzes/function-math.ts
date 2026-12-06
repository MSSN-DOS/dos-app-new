import katex from "katex";
import "katex/contrib/mhchem";

export function escapeMathText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function argumentsOf(source: string): string[] {
  const args: string[] = [];
  let start = 0,
    depth = 0,
    quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (depth < 0) throw new Error("Unbalanced parentheses");
    if (char === "," && depth === 0) {
      args.push(source.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth || quoted) throw new Error("Close parentheses and quotation marks");
  args.push(source.slice(start).trim());
  return args;
}

/** Explicit notation only: no evaluation, code execution or unit conversion. */
export function functionMathToLatex(source: string): string {
  if (!source.trim()) throw new Error("Write an expression between the $ signs");
  if (source.length > 2048)
    throw new Error("Keep each expression under 2,048 characters");
  function convert(s: string, level = 0): string {
    if (level > 24) throw new Error("Use at most 24 levels of nested functions");
    let output = "";
    for (let i = 0; i < s.length;) {
      const char = s[i];
      if (/\s/.test(char)) {
        i++;
        continue;
      }
      if (/[A-Za-z]/.test(char)) {
        let end = i;
        while (end < s.length && /[A-Za-z]/.test(s[end])) end++;
        const name = s.slice(i, end);
        while (s[end] === " ") end++;
        if (s[end] !== "(") {
          output += name === "pi" ? "\\pi " : name;
          i = end;
          continue;
        }
        let close = end + 1,
          depth = 1,
          quoted = false;
        for (; close < s.length; close++) {
          if (s[close] === '"') quoted = !quoted;
          if (!quoted) {
            if (s[close] === "(") depth++;
            if (s[close] === ")") depth--;
            if (!depth) break;
          }
        }
        if (depth) throw new Error(`Close ${name}(...)`);
        const args = argumentsOf(s.slice(end + 1, close));
        const arity = (n: number) => {
          if (args.length !== n || args.some((arg) => !arg))
            throw new Error(`${name} expects ${n} arguments`);
        };
        const value = (n: number) => convert(args[n], level + 1);
        const chemistry = (n: number) => {
          if (
            !/^"[A-Za-z0-9\s()[\].+^_-]+"$/.test(args[n]) ||
            !args[n].slice(1, -1).trim()
          )
            throw new Error(
              'Quote chemistry text, e.g. chem("SO4^2-"); use formula characters only',
            );
          return args[n].slice(1, -1).trim();
        };
        switch (name) {
          case "chem":
            arity(1);
            output += `\\ce{${chemistry(0)}}`;
            break;
          case "reaction":
          case "equilibrium":
            arity(2);
            output += `\\ce{${chemistry(0)} ${name === "reaction" ? "->" : "<=>"} ${chemistry(1)}}`;
            break;
          case "isotope":
            arity(3);
            if (
              !/^[1-9]\d{0,2}$/.test(args[0]) ||
              !/^[1-9]\d{0,2}$/.test(args[1]) ||
              Number(args[1]) > Number(args[0]) ||
              !/^[A-Z][a-z]?$/.test(args[2])
            )
              throw new Error(
                "Use isotope(mass number, atomic number, symbol), e.g. isotope(14, 6, C)",
              );
            output += `{}_{${args[1]}}^{${args[0]}}\\mathrm{${args[2]}}`;
            break;
          case "frac":
            arity(2);
            output += `\\frac{${value(0)}}{${value(1)}}`;
            break;
          case "pow":
            arity(2);
            output += `{${value(0)}}^{${value(1)}}`;
            break;
          case "sqrt":
            arity(1);
            output += `\\sqrt{${value(0)}}`;
            break;
          case "root":
            arity(2);
            output += `\\sqrt[${value(0)}]{${value(1)}}`;
            break;
          case "int":
            arity(4);
            if (!/^[A-Za-z]$/.test(args[3]))
              throw new Error("Use one variable letter, e.g. x, not dx");
            output += `\\int_{${value(0)}}^{${value(1)}} ${value(2)}\\,d${args[3]}`;
            break;
          case "diff":
            arity(2);
            if (!/^[A-Za-z]$/.test(args[1]))
              throw new Error("Use one derivative variable letter");
            output += `\\frac{d}{d${args[1]}}\\left(${value(0)}\\right)`;
            break;
          case "unit":
            arity(2);
            if (!/^"[A-Za-z0-9 /*.^()+-]+"$/.test(args[1]))
              throw new Error('Quote units, e.g. unit(9.8, "m/s^2")');
            output += `${value(0)}\\,\\mathrm{${args[1].slice(1, -1).replaceAll("*", "\\cdot ")}}`;
            break;
          case "sin":
          case "cos":
          case "tan":
          case "log":
          case "ln":
            arity(1);
            output += `\\${name}\\left(${value(0)}\\right)`;
            break;
          default:
            throw new Error(`Unknown function "${name}"`);
        }
        i = close + 1;
      } else if (char === "(") {
        let close = i + 1,
          depth = 1;
        for (; close < s.length; close++) {
          if (s[close] === "(") depth++;
          if (s[close] === ")") depth--;
          if (!depth) break;
        }
        if (depth) throw new Error("Close parentheses");
        output += `\\left(${convert(s.slice(i + 1, close), level + 1)}\\right)`;
        i = close + 1;
      } else if (char === "^") {
        const exponent = s.slice(i + 1).match(/^([+-]?\d+(?:\.\d+)?|[A-Za-z])/);
        if (!exponent) throw new Error("Use pow(base, exponent) for compound powers");
        output += `^{${exponent[1]}}`;
        i += exponent[1].length + 1;
      } else if (/[0-9.+\-=<>/!,]/.test(char)) {
        output += char;
        i++;
      } else if (char === "*") {
        output += "\\cdot ";
        i++;
      } else throw new Error(`Unsupported math character "${char}"`);
    }
    return output;
  }
  const latex = convert(source);
  if (latex.length > 2048)
    throw new Error("Keep the resulting equation under 2,048 characters");
  try {
    katex.renderToString(latex, {
      throwOnError: true,
      trust: false,
      maxExpand: 1000,
      maxSize: 20,
    });
  } catch {
    throw new Error("Check the expression syntax");
  }
  return latex;
}

/** Shared bulk/editor paste converter. Only explicit $...$ spans become atoms. */
export function functionTextToHtml(text: string): string {
  const parts: string[] = [];
  let prose = "";
  const flush = () => {
    parts.push(escapeMathText(prose).replace(/\r?\n/g, "<br>"));
    prose = "";
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && text[i + 1] === "$") {
      prose += "$";
      i++;
      continue;
    }
    if (text[i] !== "$") {
      prose += text[i];
      continue;
    }
    flush();
    const end = text.indexOf("$", i + 1);
    if (end === -1)
      throw new Error("Close every math expression with $; use \\$ for a currency sign");
    const latex = functionMathToLatex(text.slice(i + 1, end));
    parts.push(
      `<span data-type="inline-math" data-latex="${escapeMathText(latex)}"></span>`,
    );
    i = end;
  }
  flush();
  return parts.join("");
}
