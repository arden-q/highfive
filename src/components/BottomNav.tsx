"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sun,
  Target,
  Flame,
  Timer,
  User,
  BookOpen,
  Trophy,
  LayoutGrid,
  Users,
  Settings,
  Bell,
  X,
} from "lucide-react";

const tabs = [
  ["/today", "Today", Sun],
  ["/journal", "Journal", BookOpen],
  ["/goals", "Goals", Target],
  ["/challenges", "Compete", Trophy],
] as const;
const menu = [
  ["/focus", "Focus", Timer],
  ["/feed", "Feed", Flame],
  ["/friends", "Friends", Users],
  ["/activity", "Activity", Bell],
  ["/profile", "Profile", User],
  ["/settings", "Settings", Settings],
] as const;

function BottomNavInner() {
  const path = usePathname();
  const panel = useRef<HTMLDialogElement>(null);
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
            <Icon />
            {label}
          </Link>
        ))}
        <button
          aria-haspopup="dialog"
          data-active={menu.some(([url]) => path.startsWith(url))}
          onClick={() => panel.current?.showModal()}
        >
          <LayoutGrid />
          More
        </button>
      </nav>
      <dialog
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
export default function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
