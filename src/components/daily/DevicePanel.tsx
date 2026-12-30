import { useState } from "react";
import { Bell, Smartphone, Eye, ListChecks } from "lucide-react";
import { configure, isPhone, preferences } from "./device";
import { buildSchedule } from "./reminders";
import type { Item } from "./model";

export default function DevicePanel({
  id,
  items,
  close,
}: {
  id: string;
  items: Item[];
  close: () => void;
}) {
  const native = isPhone() && !!id;
  const [p, set] = useState(() =>
    native ? preferences(id) : { widget: true, titles: false, lead: -1 },
  );
  const [busy, wait] = useState(false),
    [error, report] = useState("");
  const day = buildSchedule(items, { ...p, widget: true }).days[0];
  async function apply() {
    wait(true);
    try {
      await configure(id, items, p);
      close();
    } catch (e) {
      report(
        e instanceof Error
          ? e.message
          : "Couldn’t refresh the device. Try again.",
      );
      wait(false);
    }
  }
  return (
    <div className="devices">
      <div className="lock-preview">
        <b>
          <ListChecks /> Highfive · {day.count} left
        </b>
        {p.widget ? (
          day.titles.length ? (
            day.titles.map((t, i) => <span key={i}>○ {t}</span>)
          ) : (
            <span>
              {day.count
                ? "Open Today to see your list"
                : "No tasks left today"}
            </span>
          )
        ) : (
          <span>Widget off</span>
        )}
      </div>
      {!native && (
        <p>
          Preview only. Install the native iPhone app to use alerts and widgets.
        </p>
      )}
      <label>
        <span>
          <Bell /> Starts & deadlines
        </span>
        <select
          value={p.lead}
          onChange={(e) => set({ ...p, lead: +e.target.value })}
        >
          <option value="-1">Off</option>
          <option value="0">At the scheduled time</option>
          {[5, 10, 15, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m} minutes before
            </option>
          ))}
        </select>
      </label>
      {(["widget", "titles"] as const).map((k) => (
        <button
          key={k}
          role="switch"
          aria-checked={p[k]}
          onClick={() => set({ ...p, [k]: !p[k] })}
        >
          {k === "widget" ? <Smartphone /> : <Eye />}
          {k === "widget" ? "Lock Screen widget" : "Show names on Lock Screen"}
          <i />
        </button>
      ))}
      <p>
        {p.titles
          ? "Anyone holding your phone may see task and event names in alerts or the widget."
          : "Names stay hidden in alerts and the widget."}{" "}
        Journal entries always stay private.
      </p>
      {p.widget && (
        <p>
          Hold your Lock Screen, choose Customize → Lock Screen, then tap below
          the clock to add Highfive. Open Today to refresh saved tasks.
        </p>
      )}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <button
        className="primary"
        disabled={busy}
        onClick={native ? apply : close}
      >
        {busy ? "Saving…" : native ? "Save on this iPhone" : "Close preview"}
      </button>
    </div>
  );
}
