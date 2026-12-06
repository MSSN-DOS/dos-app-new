"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelp } from "lucide-react";
import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import "./one-time-tour.css";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/auth/client-fetch";
import { resolveTourSteps } from "@/lib/tours/resolve-steps";

export interface OneTimeTourProps {
  tourKey: string;
  steps: DriveStep[];
  delayMs?: number;
  autoStart?: boolean;
}
const activeTours = new Set<string>();
type SeenResponse = { data: { seen: boolean } };

export function OneTimeTour({
  tourKey,
  steps,
  delayMs = 800,
  autoStart = true,
}: OneTimeTourProps) {
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?.id;
  const [replay, setReplay] = useState(0);
  const seen = useQuery({
    queryKey: ["page-guide", userId, tourKey],
    queryFn: () =>
      apiFetch<SeenResponse>(`/tours?tourKey=${encodeURIComponent(tourKey)}`),
    enabled: Boolean(userId) && autoStart,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const { mutate: markSeen } = useMutation({
    mutationFn: () =>
      apiFetch<SeenResponse>("/tours", {
        method: "POST",
        body: JSON.stringify({ tourKey }),
      }),
    onSuccess: () =>
      client.setQueryData(["page-guide", userId, tourKey], { data: { seen: true } }),
  });
  const request =
    replay > 0 ? replay : autoStart && seen.data?.data.seen === false ? 0 : null;

  useEffect(() => {
    if (!userId || request === null || !steps.length) return;
    const key = `${userId}:${tourKey}`;
    if (activeTours.has(key)) return;
    let cancelled = false;
    let instance: ReturnType<typeof driver> | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const previousFocus = document.activeElement;
    const launch = () => {
      if (cancelled) return;
      // Never compete with a setup/confirmation dialog. Manual help can be retried.
      if (
        document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"]')
      )
        return;
      if (document.querySelector('main [aria-busy="true"]') && tries++ < 8) {
        timer = setTimeout(launch, 500);
        return;
      }
      if (activeTours.has(key)) return;
      activeTours.add(key);
      instance = driver({
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        allowClose: true,
        allowKeyboardControl: true,
        disableActiveInteraction: true,
        overlayClickBehavior: () => undefined,
        showProgress: true,
        progressText: "Step {{current}} of {{total}}",
        showButtons: ["next", "previous", "close"],
        popoverClass: "dos-tour-popover",
        overlayOpacity: 0.55,
        stagePadding: 8,
        nextBtnText: "Next",
        prevBtnText: "Back",
        doneBtnText: "Got it",
        onPopoverRender: (popover) => {
          popover.closeButton.setAttribute("aria-label", "Close page guide");
          popover.closeButton.title = "Close guide — reopen from Page guide";
          popover.progress.setAttribute("aria-live", "polite");
        },
        onDestroyed: () => {
          activeTours.delete(key);
          if (cancelled) return;
          markSeen();
          if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
            previousFocus.focus();
        },
        steps: resolveTourSteps(steps),
      });
      instance.drive();
    };
    timer = setTimeout(launch, request > 0 ? 0 : delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      instance?.destroy();
      activeTours.delete(key);
    };
  }, [tourKey, steps, delayMs, request, userId, markSeen]);

  return (
    <Button
      type="button"
      variant="ghost"
      className="min-h-11 min-w-11 gap-2 px-2 text-sm sm:px-3"
      aria-label="Open page guide"
      title="Page guide"
      onClick={() => setReplay((value) => value + 1)}
    >
      <CircleHelp className="size-5" aria-hidden="true" />
      <span className="hidden xl:inline">Page guide</span>
    </Button>
  );
}
