import { previewDB } from "./demoGoals";
import { sessionChanged } from "@/components/daily/device";
import { createClient as connect } from "@supabase/supabase-js";
import { Capacitor, registerPlugin } from "@capacitor/core";
const vault = registerPlugin<{
  read(): Promise<{ value?: string }>;
  write(options: { value: string }): Promise<void>;
  remove(): Promise<void>;
}>("AuthVault");
const authStorage = {
  async getItem(key: string) {
    const { value } = await vault.read();
    return value ? (JSON.parse(value)[key] ?? null) : null;
  },
  async setItem(key: string, value: string) {
    const old = await vault.read();
    await vault.write({
      value: JSON.stringify({ ...JSON.parse(old.value || "{}"), [key]: value }),
    });
  },
  async removeItem(key: string) {
    const old = await vault.read();
    const data = JSON.parse(old.value || "{}");
    delete data[key];
    if (Object.keys(data).length)
      await vault.write({ value: JSON.stringify(data) });
    else await vault.remove();
  },
};
const client = connect(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
    auth: {
      storage: Capacitor.isNativePlatform() ? authStorage : undefined,
      detectSessionInUrl: false,
      persistSession: process.env.HF_DEMO !== "true",
    },
  },
);
export function createClient() {
  if (process.env.HF_DEMO === "true" && /^#\/(goals|feed)/.test(location.hash))
    return previewDB as unknown as typeof client;
  return client;
}
if (Capacitor.getPlatform() === "ios")
  client.auth.onAuthStateChange((_, s) => sessionChanged(s?.user.id || ""));
