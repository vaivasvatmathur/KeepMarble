# 0001: Toolchain differences from the brief

**TypeScript 6.0.3, not 7.1.** `typescript-eslint` 8.79 and `eslint-config-next` 16.5 require `<6.1.0`. Revisit when they support 7.

**pnpm workspace scripts, not Turborepo.** Windows Smart App Control is enforcing on the development PC and blocks the unsigned `turbo.exe` (CodeIntegrity events 3077 and 3118). We do not work around a security control. `pnpm -r` runs packages in dependency order or in parallel, which is enough at this size. The cost is no build cache.

**Serwist through `@serwist/turbopack`.** Next.js 16 builds with Turbopack, and `@serwist/next` is the webpack path.

**Leaf green darkened.** `#1E8A4C` reached 4.38:1 with its best text colour. The token is now the nearest darker shade that reaches 4.6:1 with white.
