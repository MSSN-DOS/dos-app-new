export const bulkExamples = {
  options: `1. Evaluate $int(0, 1, pow(x, 2), x)$.
A. $frac(1, 2)$
B. $frac(1, 3)$
C. 1
D. 3
Answer: B

2. Which value has the SI unit of acceleration?
A. $unit(9.8, "kg")$
B. $unit(9.8, "m/s^2")$
C. $unit(9.8, "s")$
Answer: B`,
  fill_in_gap: `1. Nigeria's capital is [gap].
Answer: Abuja

2. The SI units of force and energy are [gap] and [gap].
Answer: N | J`,
  true_false: `1. $frac(1, 2)$ equals 0.5.
Answer: True

2. $pow(2, 3)$ equals 6.
Answer: False`,
} as const;
export type BulkQuestionType = keyof typeof bulkExamples;
export const bulkTypeLabels: Record<BulkQuestionType, string> = {
  options: "Options",
  fill_in_gap: "Fill in the gap",
  true_false: "True / False",
};
export const bulkMathExamples = [
  "frac(a, b)",
  "pow(x, 2)",
  "sqrt(x)",
  "root(3, x)",
  "int(0, 1, x, x)",
  "diff(pow(x, 2), x)",
  'unit(9.8, "m/s^2")',
  "sin(x), cos(x), tan(x), log(x), ln(x)",
  'chem("H2SO4"), chem("SO4^2-")',
  'reaction("2 H2 + O2", "2 H2O")',
  'equilibrium("N2 + 3 H2", "2 NH3")',
  "isotope(14, 6, C)",
];
export function bulkAiInstructions(type: BulkQuestionType): string {
  return `Create DOS quiz questions of type: ${bulkTypeLabels[type]}. Maximum 100 questions per batch. Number questions; separate question blocks with a blank line. End each block with exactly one Answer: line. Options: label A., B., C. etc. in order, at least two options, exactly one correct; use Answer: B. Fill in the gap: use [gap] and plain-text answers; separate answers for different gaps with | in order. Gap grading uses trimmed, case-insensitive exact match, not alternatives or symbolic equivalence. True / False: use Answer: True or Answer: False. Use $...$ for maths in question text and options; never in accepted gap answers. Functions: ${bulkMathExamples.join("; ")}. Nest functions, e.g. $int(0, 1, frac(sqrt(x), 2), x)$. The final integral argument is one variable letter, e.g. x, not dx. Simple arithmetic and x^2 also work; use pow for compound powers. Chemistry arguments are quoted formula text; use reaction or equilibrium for arrows and isotope(mass, atomic number, symbol) for isotopes. Formats notation only, does not calculate or balance reactions. No LaTeX commands, Markdown fences, explanations or images. Supply correct answer keys. Escape literal currency signs as \\$.\n\nExample:\n${bulkExamples[type]}`;
}
