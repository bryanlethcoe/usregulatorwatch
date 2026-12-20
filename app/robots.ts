import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "CCBot",
          "Google-Extended",
          "anthropic-ai",
          "ClaudeBot",
          "Claude-Web",
          "Bytespider",
          "Amazonbot",
          "meta-externalagent",
          "FacebookBot",
          "Applebot-Extended",
          "Diffbot",
          "Omgilibot",
          "YouBot",
          "cohere-ai",
          "PerplexityBot",
          "ImagesiftBot",
        ],
        disallow: "/",
      },
    ],
    sitemap: "https://usregulatorwatch.com/sitemap.xml",
  };
}
