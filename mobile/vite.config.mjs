import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "NEXT_PUBLIC_");
  const demo = mode === "demo";
  const url = env.NEXT_PUBLIC_SUPABASE_URL,
    key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (
    !demo &&
    (!url?.startsWith("https://") || !key || key.startsWith("sb_secret_"))
  )
    throw Error(
      "Configure the HTTPS Supabase URL and publishable client key in .env.local",
    );
  if (
    !demo &&
    key.startsWith("eyJ") &&
    JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role !== "anon"
  )
    throw Error("Use the public client key only");
  return {
    root: resolve("mobile"),
    base: "./",
    plugins: [tailwind(), viteSingleFile()],
    resolve: {
      alias: {
        "@/lib/supabase": resolve("mobile/client.ts"),
        "@": resolve("src"),
        "next/link": resolve("mobile/router.tsx"),
        "next/navigation": resolve("mobile/router.tsx"),
      },
    },
    define: {
      "process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(
        demo ? "https://preview.invalid" : url,
      ),
      "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        demo ? "preview" : key,
      ),
      "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(
        demo ? "" : env.NEXT_PUBLIC_SITE_URL || "",
      ),
      "process.env.HF_DEMO": JSON.stringify(demo ? "true" : "false"),
    },
    build: {
      target: "safari16",
      outDir: resolve(demo ? "preview" : "dist"),
      emptyOutDir: true,
      assetsInlineLimit: 5000000,
      chunkSizeWarningLimit: 1800,
    },
  };
});
