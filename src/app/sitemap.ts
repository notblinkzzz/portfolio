import type { MetadataRoute } from "next";
import { projects } from "@/content/projects";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const routes = ["", "/about", "/projects", "/credentials", "/contact"];
  return [
    ...routes.map((route) => ({ url: new URL(route || "/", baseUrl).toString(), changeFrequency: "monthly" as const, priority: route === "" ? 1 : 0.7 })),
    ...projects.map((project) => ({ url: new URL(`/projects/${project.slug}`, baseUrl).toString(), changeFrequency: "monthly" as const, priority: 0.8 })),
  ];
}
