"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "highfive_install_dismissed";

export default function InstallPrompt() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem(DISMISS_KEY) === "true";
    if (dismissed) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);

    if (isIos && isSafari && !isStandalone) {
      setShow(true);
    }
  }, []);

  if (!show) return null;

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, "true");
    setShow(false);
  }

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-[#e3dfd4] bg-[#fffefa] p-4 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[#373b35]">
            Install Highfive on your iPhone
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#65695f]">
            Tap the <span className="font-semibold">Share</span> button in
            Safari, then choose{" "}
            <span className="font-semibold">Add to Home Screen</span> for the
            full-screen app experience.
          </p>
        </div>
        <button
          onClick={dismiss}
          aria-label="Dismiss install banner"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f3f1ed] text-sm text-[#777c70] hover:bg-[#e8e5dc]"
        >
          ×
        </button>
      </div>
    </div>
  );
}
