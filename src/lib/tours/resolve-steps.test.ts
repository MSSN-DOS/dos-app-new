import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveTourSteps } from "./resolve-steps";
afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});
describe("responsive guide targets", () => {
  it("uses the visible target rather than a hidden mobile/desktop duplicate", () => {
    document.body.innerHTML =
      '<button class="target" hidden>Hidden</button><button class="target">Visible</button>';
    const visible = document.querySelectorAll("button")[1];
    vi.spyOn(visible, "getClientRects").mockReturnValue([
      { width: 44 },
    ] as unknown as DOMRectList);
    expect(resolveTourSteps([{ element: ".target" }])[0].element).toBe(visible);
  });
  it("keeps an explanation as a centred step when optional content is missing", () => {
    const popover = { title: "Weekend quizzes", description: "Only on weekends" };
    const result = resolveTourSteps([{ element: ".missing", popover }]);
    expect(result).toEqual([{ popover }]);
  });
});
