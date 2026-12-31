/**
 * Makes the keys that sign notifications, and the secret that lets the database call the sender.
 *   pnpm push:keys                                   sets up the local stack; keeps keys that are there
 *   pnpm push:keys <project-ref> <contact address>   prints SQL to run once in the hosted SQL editor
 * New keys end every notification that people have allowed, so never replace keys that are in use.
 */
import { execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";

const [ref, contact] = process.argv.slice(2);
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
const sqlFor = (address, subject) => {
  const values = {
    vapid_public: ecdh.getPublicKey("base64url"), vapid_private: ecdh.getPrivateKey().toString("base64url").padStart(43, "A"),
    vapid_subject: subject, dispatch_secret: randomBytes(32).toString("base64url"), dispatch_url: address,
  };
  return `do $$ begin
  if exists (select 1 from vault.secrets where name = 'vapid_public') then raise notice 'Keys are there already. Nothing changed.'; return; end if;
${Object.entries(values).map(([name, value]) => `  perform vault.create_secret(${quote(value)}, ${quote(name)});`).join("\n")}
end $$;`;
};
if (ref) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^(mailto:.+@.+|https:\/\/.+)$/.test(contact ?? "")) {
    console.error("Use: pnpm push:keys <project-ref> <mailto:you@example.com or https://your-site>");
    process.exit(1);
  }
  console.log(sqlFor(`https://${ref}.supabase.co/functions/v1/dispatch`, contact));
} else {
  execFileSync("docker", ["exec", "-i", "supabase_db_keepmarble", "psql", "-U", "postgres", "-q", "-v", "ON_ERROR_STOP=1"],
    { input: sqlFor("http://supabase_kong_keepmarble:8000/functions/v1/dispatch", "mailto:local@example.test"), stdio: ["pipe", "inherit", "inherit"] });
  console.log("Notifications are set up on the local stack.");
}
