"use client";
import * as React from "react";

type WebkitDocument = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> };
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const fsElement = () => {
  const d = document as WebkitDocument;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
};

function subscribe(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  document.addEventListener("webkitfullscreenchange", cb);
  return () => {
    document.removeEventListener("fullscreenchange", cb);
    document.removeEventListener("webkitfullscreenchange", cb);
  };
}

/**
 * Browser full screen for the whole page (the editor fills it), using the standard Fullscreen API
 * with the webkit-prefixed fallback older iPad Safari needs. The page rather than the editor element
 * goes full screen so menus and dialogs, which render at the end of <body>, stay visible. iPhone
 * Safari has no element full screen, so `supported` is false there and the control is hidden.
 */
export function useFullscreen() {
  const active = React.useSyncExternalStore(subscribe, () => !!fsElement(), () => false);
  const supported = React.useSyncExternalStore(
    () => () => {},
    () => {
      const d = document as WebkitDocument;
      return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
    },
    () => false,
  );

  const toggle = React.useCallback(async () => {
    const d = document as WebkitDocument;
    try {
      if (fsElement()) {
        await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
        return;
      }
      const el = document.documentElement as WebkitElement;
      await (el.requestFullscreen?.({ navigationUI: "hide" }) ?? el.webkitRequestFullscreen?.());
    } catch {
      // The browser refused (e.g. not triggered by a click); nothing to undo.
    }
  }, []);

  return { active, supported, toggle };
}
