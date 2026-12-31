"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Target,
  Newspaper,
  Timer,
  User,
  Notebook,
  Trophy,
  UserRound,
  Users,
  Settings,
  Bell,
  X,
} from "lucide-react";

import HighfiveLogo from "./HighfiveLogo";
const tabs = [
  ["/today", "Today", CalendarDays],
  ["/goals", "Goals", Target],
  ["/feed", "Feed", Newspaper],
  ["/challenges", "Compete", Trophy],
  ["/journal", "Journal", Notebook],
] as const;
const menu = [
  ["/focus", "Focus", Timer],
  ["/friends", "Friends", Users],
  ["/activity", "Activity", Bell],
  ["/profile", "Profile", User],
  ["/settings", "Settings", Settings],
] as const;

function BottomNavInner() {
  const panel = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  if (path === "/login" || path === "/signup") return null;
  return (
    <>
      <nav aria-label="Primary navigation" className="day-dock">
        {tabs.map(([href, label, Icon]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
          >
            <span>
              <Icon />
            </span>
            {label}
          </Link>
        ))}
      </nav>
      <dialog
        id="hf-tools"
        ref={panel}
        className="day-menu"
        aria-label="More tools"
        onClick={(e) => {
          if (e.target === panel.current) panel.current.close();
        }}
      >
        <div>
          <header>
            <h2>More</h2>
            <button aria-label="Close" onClick={() => panel.current?.close()}>
              <X />
            </button>
          </header>
          <section>
            {menu.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                onClick={() => panel.current?.close()}
              >
                <Icon />
                {label}
              </Link>
            ))}
          </section>
        </div>
      </dialog>
    </>
  );
}

export function AppHeader({ reminders }: { reminders?: () => void }) {
  return (
    <>
      <header className="brand-row">
        <HighfiveLogo />
        <div>
          {reminders ? (
            <button aria-label="Reminders and Lock Screen" onClick={reminders}>
              <Bell />
            </button>
          ) : (
            <Link href="/activity" aria-label="Activity">
              <Bell />
            </Link>
          )}
          <button
            className="account-menu"
            aria-label="More"
            aria-haspopup="dialog"
            onClick={() =>
              document
                .querySelector<HTMLDialogElement>("#hf-tools")
                ?.showModal()
            }
          >
            <UserRound />
          </button>
        </div>
      </header>
    </>
  );
}
export default function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
