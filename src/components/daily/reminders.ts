import { key, shift, type Item } from "./model";

export const defaults = { widget: false, titles: false, lead: -1 };
export type Preferences = typeof defaults;

// Deliberately construct a minimal payload. Never serialize the planner or its notes.
export function buildSchedule(
  items: Item[],
  prefs: Preferences,
  now = new Date(),
) {
  const open = items.filter((x) => !x.done);
  const days = prefs.widget
    ? Array.from({ length: 7 }, (_, i) => {
        const day = shift(key(now), i);
        const list = open
          .filter((x) => !x.event && x.day === day)
          .sort(
            (a, b) =>
              Number(!!b.star) - Number(!!a.star) ||
              (a.time || "99").localeCompare(b.time || "99"),
          );
        return {
          day,
          count: list.length,
          titles: prefs.titles
            ? list.slice(0, 2).map((x) => x.title.trim().slice(0, 80))
            : [],
        };
      })
    : [];
  const alerts =
    prefs.lead < 0
      ? []
      : open
          .flatMap((x) => {
            const start = x.time ? x.day + "T" + x.time : "";
            return [...new Set([start, x.due].filter(Boolean))].flatMap(
              (when) => {
                const at = new Date(when).getTime() - prefs.lead * 60000;
                if (!Number.isFinite(at) || at <= now.getTime()) return [];
                const kind =
                  when === x.due ? "Deadline" : x.event ? "Event" : "Task";
                const time = new Date(when).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                });
                return [
                  {
                    at,
                    body:
                      kind +
                      " at " +
                      time +
                      (prefs.titles ? " · " + x.title.slice(0, 80) : ""),
                  },
                ];
              },
            );
          })
          .sort((a, b) => a.at - b.at)
          .slice(0, 60);
  return { days, alerts };
}
