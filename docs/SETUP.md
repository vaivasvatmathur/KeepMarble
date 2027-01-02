# Setup

Account steps are added here when the code that needs them exists. Nothing here costs money.

## Desktop build tools (Windows)
Needed for `apps/desktop` only. Run in PowerShell; the second command asks for administrator approval and downloads several GB.

```powershell
winget install --id Rustlang.Rustup -e
```

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Restart the terminal, then check:

```powershell
rustc -vV
```

This PC has Smart App Control on, which blocks unsigned programs, including our own desktop app and many build tools. Installing Rust here is of little use while it stays on. See decision 0002.

## Run the app on your PC
Start Docker Desktop, then:

```powershell
pnpm install
```

```powershell
pnpm db:start
```

```powershell
pnpm env:local
```

For notifications, once on each new local database:

```powershell
pnpm push:keys
```

```powershell
pnpm dev
```

Open http://localhost:3000. Local sign-in emails arrive at http://127.0.0.1:54324, not in your real inbox.

## GitHub (for CI and the widget trial)
1. Create an empty repository on github.com and push this folder to it.
2. CI runs by itself. For the widget: **Actions**, **Widget trial**, **Run workflow**.

## Google sign-in
1. In Google Cloud Console, create a project, then **APIs & Services**, **Credentials**, **Create credentials**, **OAuth client ID**, type **Web application**.
2. Authorised redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`.
3. In Supabase: **Authentication**, **Sign In / Providers**, **Google**. Paste the client ID and secret there, never in this repository.
4. In Supabase: **Authentication**, **URL Configuration**. Add `https://<your-site>/auth/callback`.
5. Set `NEXT_PUBLIC_GOOGLE_SIGN_IN=on`.

## AI answers and web lookups
All optional. Put the values in `apps/web/.env.local` on your PC, or in the host's environment settings, never in git. Restart the app afterwards.

1. **Groq:** on console.groq.com create an API key. Set `GROQ_API_KEY`.
2. **Cloudflare Workers AI** (used when Groq is full): in the Cloudflare dashboard copy the account ID and create an API token for Workers AI. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
3. **Tavily:** on app.tavily.com create an API key. Set `TAVILY_API_KEY`.

Do not add a payment card to any of them: without one, they stop at the free limit. Before launch, read each provider's data policy and turn off data retention where it is offered.

To test a real model against hidden instructions (up to 15 minutes, because free limits make it pause):

```powershell
$env:GROQ_API_KEY = Read-Host "Groq key"; pnpm eval gate
```

On a hosted Supabase project, publish the embedding function once:

```powershell
pnpm exec supabase functions deploy embed
```

## Reminders and notifications on a hosted project
1. Publish the sender once:

```powershell
pnpm exec supabase functions deploy dispatch
```

2. Print the SQL that makes the keys. Use your own project reference and an address where push services can reach you:

```powershell
pnpm push:keys <project-ref> mailto:you@example.com
```

3. Paste it once in the Supabase **SQL Editor** and run it. It holds a private key, so do not save it in a file or in git. It changes nothing if keys exist: new keys would end every notification that people have allowed.

Without this, reminders still show inside the app.

## Desktop installers
GitHub builds them; your PC needs no extra tools. This needs the website at a public https address first.

1. On GitHub: **Settings**, **Secrets and variables**, **Actions**, **Variables**. Add `KEEPMARBLE_SITE` (the website), `KEEPMARBLE_API` (the Supabase URL) and `KEEPMARBLE_API_KEY` (the publishable key). All three are public values. Never put the secret key there.
2. Publish a version. GitHub tests it, builds for Windows and macOS, and makes a release with checksums:

```powershell
git tag desktop-v0.1.0; git push origin desktop-v0.1.0
```

3. Set `NEXT_PUBLIC_DESKTOP_RELEASE` on the website to the address of that release. The download page then links to it.
4. Do the test in `DESKTOP-TEST.md`.

On a hosted Supabase project, also copy `supabase/templates/sign_in.html` into **Authentication**, **Email**, for both the magic link and the confirmation email. Without the code in it, nobody can sign in inside the app's own window.

## Before many people use it
1. **Uptime:** point a free uptime service at `https://<your-site>/api/health`. It answers 200, or 503 when the database is down.
2. **Email:** add your own mail service in Supabase (**Authentication**, **SMTP**). The built-in one sends only a few emails an hour, so sign-ups would stop.
3. **Contact and terms:** the privacy page needs an address where people can reach you, and you may need terms of use. Only you can supply these; ask someone who knows the law where you live.
4. **Load:** run `pnpm load` on your PC after a database change. It refuses to run anywhere but the local stack.

## Accounts needed later
| Service | Used for | Phase | Without it |
| --- | --- | --- | --- |
| Supabase project | Hosted database, auth, functions | 1 | Local Docker stack |
| Google OAuth client | Google sign-in | 1 | Email link |
| Groq, Cloudflare Workers AI | Answers | 3 | Passages only |
| Tavily | Web lookups | 3 | Web section off |
