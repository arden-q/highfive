"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Newspaper, Timer, Users, UserRound } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: House },
  { href: "/feed", label: "Feed", icon: Newspaper },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/profile", label: "Profile", icon: UserRound },
];

function BottomNavInner() {
  const pathname = usePathname();

  if (pathname === "/login" || pathname === "/signup") {
    return null;
  }

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-hf-border bg-[var(--hf-nav-bg)] backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-2">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-[var(--hf-active-bg)] text-hf-primary"
                  : "text-[var(--hf-muted-icon)] hover:text-hf-text"
              }`}
            >
              <Icon
                size={20}
                strokeWidth={isActive ? 2.25 : 1.75}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
