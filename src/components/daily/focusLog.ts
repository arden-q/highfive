import { key } from "./model";
// Never attribute legacy all-time session counts to a particular day.
const demoLog: Record<string, number> = { [key()]: 45 };
function storageKey(owner: string, day: string) {
  return "hf_minutes:" + owner + ":" + day;
}
export function focusMinutes(owner: string, day: string) {
  if (process.env.HF_DEMO === "true") return demoLog[day] || 0;
  if (!owner) return 0;
  try {
    return Math.max(
      0,
      Number(localStorage.getItem(storageKey(owner, day))) || 0,
    );
  } catch {
    return 0;
  }
}
export function recordFocus(owner: string, minutes: number) {
  const day = key(),
    total = focusMinutes(owner, day) + minutes;
  if (process.env.HF_DEMO === "true") {
    demoLog[day] = total;
    return;
  }
  if (!owner) return;
  try {
    localStorage.setItem(storageKey(owner, day), String(total));
  } catch {
    /* Local storage can be disabled. */
  }
}
