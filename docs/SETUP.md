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

## Accounts needed later
| Service | Used for | Phase | Without it |
| --- | --- | --- | --- |
| Supabase project | Hosted database, auth, functions | 1 | Local Docker stack |
| Google OAuth client | Google sign-in | 1 | Email link |
| Groq, Cloudflare Workers AI | Answers | 3 | Passages only |
| Tavily | Web lookups | 3 | Web section off |
