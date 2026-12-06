import type { DriveStep } from "driver.js";

/** Keep useful guidance even when its optional target is absent or hidden. */
export function resolveTourSteps(
  steps: DriveStep[],
  root: Document = document,
): DriveStep[] {
  return steps.map((step) => {
    if (typeof step.element !== "string") return step;
    const target = [...root.querySelectorAll(step.element)].find((element) => {
      const style = root.defaultView?.getComputedStyle(element);
      return (
        element.getClientRects().length > 0 &&
        style?.visibility !== "hidden" &&
        style?.display !== "none"
      );
    });
    const rest = { ...step };
    delete rest.element;
    return target ? { ...rest, element: target } : rest;
  });
}
