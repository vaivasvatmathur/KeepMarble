import { createSerwistRoute } from "@serwist/turbopack";

const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? crypto.randomUUID();
const pages = ["/app", "/app/ask", "/app/note", "/app/settings"];

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "src/app/sw.ts",
  additionalPrecacheEntries: pages.map((url) => ({ url, revision })),
  useNativeEsbuild: true,
});
