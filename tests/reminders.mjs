import assert from "node:assert/strict";
import { build } from "esbuild";
const out = await build({
  entryPoints: ["src/components/daily/reminders.ts"],
  write: false,
  bundle: true,
  format: "esm",
});
const { buildSchedule, defaults } = await import(
  "data:text/javascript;base64," +
    Buffer.from(out.outputFiles[0].contents).toString("base64")
);
const now = new Date("2027-02-28T10:00:00");
const task = {
  title: "Private name",
  time: "11:00",
  day: "2027-02-28",
  due: "2027-02-28T12:00",
  notes: "secret",
  steps: [{ title: "secret" }],
};
const prefs = { widget: true, titles: false, lead: 10 };
const items = [
  task,
  { ...task, done: true },
  { ...task, time: "09:00", due: "", event: true },
  { ...task, time: "", due: "", star: true, title: "First" },
];
assert.deepEqual(buildSchedule(items, defaults, now), { days: [], alerts: [] });
const hidden = buildSchedule(items, prefs, now);
assert.equal(hidden.days[0].count, 2);
assert.equal(hidden.days[1].day, "2027-03-01");
assert.equal(hidden.alerts.length, 2);
assert.equal(hidden.alerts[0].at, +new Date("2027-02-28T10:50"));
assert.doesNotMatch(JSON.stringify(hidden), /Private name|secret|First/);
const visible = buildSchedule(items, { ...prefs, titles: true }, now);
assert.deepEqual(visible.days[0].titles, ["First", "Private name"]);
assert.doesNotMatch(JSON.stringify(visible), /secret/);
assert.equal(
  buildSchedule([{ ...task, time: "12:00" }], prefs, now).alerts.length,
  1,
);
assert.equal(
  buildSchedule([{ ...task, done: true }], prefs, now).alerts.length,
  0,
);
assert.equal(buildSchedule(Array(70).fill(task), prefs, now).alerts.length, 60);
console.log("Reminder timing, privacy, widget ordering and completion passed");

// Emulate the Capacitor boundary and observe only the data passed to native code.
const calls = [];
globalThis.window = {
  webkit: { messageHandlers: { bridge: {} } },
  Capacitor: {
    PluginHeaders: [
      {
        name: "DayBridge",
        methods: ["clear", "sync", "enable"].map((name) => ({
          name,
          rtype: "promise",
        })),
      },
    ],
    nativePromise: async (_, name, payload) => {
      calls.push({ name, payload });
      return { granted: true };
    },
  },
};
Object.assign(globalThis, window);
const memory = new Map();
globalThis.localStorage = {
  getItem: (k) => memory.get(k),
  setItem: (k, v) => memory.set(k, v),
  removeItem: (k) => memory.delete(k),
};
const bundle = await build({
  entryPoints: ["src/components/daily/device.ts"],
  write: false,
  bundle: true,
  format: "esm",
});
const device = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
device.sessionChanged("A");
await device.configure("A", items, prefs);
assert.deepEqual(
  calls.map((c) => c.name),
  ["clear", "enable", "sync"],
);
assert.doesNotMatch(JSON.stringify(calls), /secret|Private name/);
device.sessionChanged("B");
await device.syncDevice("A", items);
await device.syncDevice("B", []);
assert.deepEqual(
  calls.slice(-2).map((c) => c.name),
  ["clear", "sync"],
);
assert.deepEqual(calls.at(-1).payload, { days: [], alerts: [] });
device.sessionChanged("");
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(calls.at(-1).name, "clear");
console.log("Mock iOS permission, session isolation and logout passed");
