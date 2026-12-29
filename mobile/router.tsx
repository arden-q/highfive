import { useSyncExternalStore, type ComponentProps } from "react";
function listen(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
export function useRoute() {
  return useSyncExternalStore(
    listen,
    () => window.location.hash.slice(1) || "/today",
  );
}
export function usePathname() {
  const p = useRoute().split("?")[0];
  return p === "/" ? "/today" : p;
}
export function useSearchParams() {
  return new URLSearchParams(useRoute().split("?")[1] || "");
}
export function useParams() {
  return { id: usePathname().split("/")[2] };
}
export function useRouter() {
  return {
    push: (path: string) => {
      window.location.hash = path;
    },
    refresh: () => window.dispatchEvent(new Event("hashchange")),
  };
}
export default function Link({ href, ...props }: ComponentProps<"a">) {
  return <a {...props} href={href?.startsWith("/") ? "#" + href : href} />;
}
