// Writes apps/web/.env.local from the running local Supabase stack.
import { execSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
const file = "apps/web/.env.local";
if (existsSync(file) && !process.argv.includes("--force")) {
  console.log(`${file} exists. Use --force to replace it.`);
  process.exit(0);
}
const out = execSync("pnpm exec supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const read = (key) => {
  const value = new RegExp(`^${key}="?([^"\\r\\n]+)`, "m").exec(out)?.[1];
  if (!value) throw new Error(`${key} is missing. Is the local stack running? Try: pnpm db:start`);
  return value;
};
writeFileSync(
  file,
  `NEXT_PUBLIC_SUPABASE_URL=${read("API_URL")}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${read("PUBLISHABLE_KEY")}\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\nNEXT_PUBLIC_GOOGLE_SIGN_IN=off\n`,
);
console.log(`Wrote ${file}`);
