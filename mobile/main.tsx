import CompetitionDemo from "./CompetitionDemo";
import { createRoot } from "react-dom/client";
import { useEffect, type ComponentType } from "react";
import "@fontsource-variable/geist";
import "@/app/globals.css";
import BottomNav from "@/components/BottomNav";
import { usePathname, useRoute } from "./router";
import Today from "@/app/today/page";
import Journal from "@/app/journal/page";
import Activity from "@/app/activity/page";
import Challenges from "@/app/challenges/page";
import Feed from "@/app/feed/page";
import Focus from "@/app/focus/page";
import Friends from "@/app/friends/page";
import Goals from "@/app/goals/page";
import Login from "@/app/login/page";
import Privacy from "@/app/privacy/page";
import Profile from "@/app/profile/page";
import Member from "@/app/profile/[id]/page";
import Settings from "@/app/settings/page";
import Signup from "@/app/signup/page";
import App from "@/components/daily/App";
import { readSample, writeSample } from "./demoGoals";
const routes: Record<string, ComponentType> = {
  "/today": Today,
  "/journal": Journal,
  "/activity": Activity,
  "/challenges": Challenges,
  "/feed": Feed,
  "/focus": Focus,
  "/friends": Friends,
  "/goals": Goals,
  "/login": Login,
  "/privacy": Privacy,
  "/profile": Profile,
  "/settings": Settings,
  "/signup": Signup,
};
const demo = process.env.HF_DEMO === "true";
try {
  document.documentElement.classList.toggle(
    "light",
    localStorage.getItem("hf_theme") !== "dark",
  );
} catch {}
// Keep older root-relative links inside the native hash router.
document.addEventListener("click", (e) => {
  if (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  const anchor = e.target instanceof Element ? e.target.closest("a") : null;
  const href = anchor?.getAttribute("href");
  if (
    !href ||
    !href.startsWith("/") ||
    href.startsWith("//") ||
    anchor?.target ||
    anchor?.hasAttribute("download")
  )
    return;
  e.preventDefault();
  window.location.hash = href;
});
function Shell() {
  const path = usePathname(),
    route = useRoute();

  const Screen = path.startsWith("/profile/") ? Member : routes[path] || Today;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (path === "/today" || path === "/journal") return;
    const open = () => {
      window.location.hash = "/today";
    };
    window.addEventListener("hf-open-today", open);
    return () => window.removeEventListener("hf-open-today", open);
  }, [path]);
  let content: React.ReactNode = <Screen key={route} />;
  if (demo && ["/today", "/journal"].includes(path))
    content = (
      <App
        key={path}
        journal={path === "/journal"}
        name="Alex"
        initial={{
          ...readSample(),
          light: document.documentElement.classList.contains("light"),
        }}
        save={async (data) => writeSample(data)}
      />
    );
  else if (demo && ["/challenges"].includes(path)) content = null;
  else if (
    demo &&
    !["/feed", "/goals", "/focus", "/settings", "/privacy"].includes(path)
  )
    content = (
      <main className="mx-auto max-w-lg p-6">
        <h1 className="text-3xl font-bold">Community</h1>
        <p className="mt-4 text-hf-secondary">
          Friends, shared wins and competitions require a connected Highfive
          account. Private journal entries never appear here.
        </p>
      </main>
    );
  return (
    <>
      {demo && (
        <div
          style={{ paddingTop: "calc(4px + env(safe-area-inset-top))" }}
          className="text-center text-xs text-hf-secondary py-1"
        >
          Preview · Fictional data · Resets on reload
        </div>
      )}
      {content}
      {demo && (
        <div hidden={!["/challenges"].includes(path)}>
          <CompetitionDemo />
        </div>
      )}
      <BottomNav />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Shell />);
