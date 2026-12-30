import { Capacitor, registerPlugin } from "@capacitor/core";
import { buildSchedule, defaults, type Preferences } from "./reminders";
import type { Item } from "./model";

export const isPhone = () => Capacitor.getPlatform() === "ios";
const bridge = registerPlugin<{
  enable(): Promise<{ granted: boolean }>;
  sync(payload: ReturnType<typeof buildSchedule>): Promise<void>;
  clear(): Promise<void>;
}>("DayBridge");
let owner = "",
  queue = Promise.resolve(),
  last = "";
function serial(run: () => Promise<void>) {
  const result = queue.then(run);
  queue = result.catch(() => {
    window.dispatchEvent(new Event("hf-device-error"));
  });
  return result;
}
export function sessionChanged(id: string) {
  if (!isPhone() || (id && owner === id)) return;
  owner = id;
  last = "";
  // Keep the previous snapshot only for the same restored account.
  if (!id || localStorage.getItem("hf-device-owner") !== id) {
    void serial(() => bridge.clear());
  }
  if (id) localStorage.setItem("hf-device-owner", id);
  else localStorage.removeItem("hf-device-owner");
}
export function preferences(id: string): Preferences {
  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem("hf-alerts-" + id) || "{}"),
    };
  } catch {
    return defaults;
  }
}
export function syncDevice(id: string, items: Item[], force = false) {
  if (!isPhone() || !id || id !== owner) return Promise.resolve();
  const payload = buildSchedule(items, preferences(id));
  const hash = JSON.stringify(payload);
  return serial(async () => {
    if (owner !== id || (!force && hash === last)) return;
    await bridge.sync(payload);
    if (owner === id) last = hash;
  });
}
export async function configure(id: string, items: Item[], prefs: Preferences) {
  if (!isPhone() || !id || id !== owner)
    throw Error("Open Today in the signed-in iPhone app.");
  await queue;
  if (id !== owner) throw Error("Account changed.");
  const blocked = prefs.lead >= 0 && !(await bridge.enable()).granted;
  if (id !== owner) throw Error("Account changed.");
  localStorage.setItem(
    "hf-alerts-" + id,
    JSON.stringify({ ...prefs, lead: blocked ? -1 : prefs.lead }),
  );
  await syncDevice(id, items, true);
  if (blocked)
    throw Error(
      "Reminders are off. Allow notifications for Highfive in iPhone Settings, then retry.",
    );
}
