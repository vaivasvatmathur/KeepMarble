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

## Accounts needed later
| Service | Used for | Phase | Without it |
| --- | --- | --- | --- |
| Supabase project | Hosted database, auth, functions | 1 | Local Docker stack |
| Google OAuth client | Google sign-in | 1 | Email link |
| Groq, Cloudflare Workers AI | Answers | 3 | Passages only |
| Tavily | Web lookups | 3 | Web section off |
