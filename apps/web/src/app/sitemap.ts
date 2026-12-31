import type { MetadataRoute } from "next";
import { env } from "@/env";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/demo", "/privacy"].map((path) => ({ url: `${env.NEXT_PUBLIC_SITE_URL}${path}` }));
}
