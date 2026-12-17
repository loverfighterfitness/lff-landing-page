import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { routeStatus, seoBody, seoHead } from "./seo";
import { localPages } from "@shared/localPages";
import { articles, LEARN_INDEX } from "@shared/articles";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function setupVite(app: Express, server: Server) {
  // Dynamic imports — only run in dev mode. Use variable paths so esbuild doesn't bundle them.
  const nanoidPkg = "nanoid";
  const vitePkg = "vite";
  const viteConfigPath = path.resolve(__dirname, "../..", "vite.config.ts");
  const { nanoid } = await import(nanoidPkg);
  const { createServer: createViteServer } = await import(vitePkg);
  const viteConfig = (await import(viteConfigPath)).default;

  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        __dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(__dirname, "../..", "dist", "public")
      : path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // The coach app keeps its data in SQLite on the web, which needs SharedArrayBuffer, which needs these
  // two headers on everything it loads (expo-sqlite's documented hosting setup).
  app.use("/app", (_req, res, next) => {
    res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    next();
  });

  app.use(
    express.static(distPath, {
      redirect: false,
      index: false, // "/" must reach the catch-all below for its SEO injection
      setHeaders(res, filePath) {
        // Hashed build assets never change; media is versioned by filename.
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else if (/\.(mp4|jpe?g|png|webp|svg)$/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=604800");
        }
      },
    })
  );

  // The LFF coaching app's web build (lff-coaching-app: `npm run export:web`, copied to client/public/app).
  // Every /app route gets that app's own index; it is a signed-in coach tool, so never indexed.
  const coachAppIndex = path.resolve(distPath, "app", "index.html");
  app.get(["/app", "/app/"], (_req, res) => res.redirect(302, "/app/coach"));
  app.get("/app/*", (_req, res) => {
    res.setHeader("X-Robots-Tag", "noindex");
    res.sendFile(coachAppIndex);
  });

  // fall through to index.html if the file doesn't exist
  const indexHtml = fs.existsSync(path.resolve(distPath, "index.html"))
    ? fs.readFileSync(path.resolve(distPath, "index.html"), "utf-8")
    : "";
  app.use("*", (req, res) => {
    const route = req.originalUrl.split("?")[0].replace(/\/+$/, "");
    const { status, noindex } = routeStatus(route);
    if (noindex) res.setHeader("X-Robots-Tag", "noindex");
    if (!indexHtml) {
      res.status(status).sendFile(path.resolve(distPath, "index.html"));
      return;
    }
    const meta = ROUTE_META[route];
    let html = meta ? withRouteMeta(indexHtml, meta) : indexHtml;
    html = html
      .replace("</head>", `    ${seoHead(route)}\n  </head>`)
      .replace('<div id="root"></div>', `<div id="root">${seoBody(route)}</div>`);
    res.status(status).set("Content-Type", "text/html").send(html);
  });
}

type RouteMeta = { title: string; description: string; url: string; image?: string };

// Per-route <head> so shared links (Instagram, iMessage) and Google see the right page,
// not the homepage's coaching copy. Crawlers for link previews don't run JS.
const ROUTE_META: Record<string, RouteMeta> = {
  "/shop": {
    title: "LFF Merch | Tees, Lifting Straps, Wrist Cuffs & Socks",
    description:
      "Official Lover Fighter Fitness merch. Heavyweight drop-shoulder tees, lifting straps, wrist cuffs and crew socks. Limited drops, shipped Australia-wide.",
    url: "https://www.loverfighterfitness.com/shop",
    image: "https://www.loverfighterfitness.com/shop/hero-poster.jpg",
  },
  "/program": {
    title: "The Hypertrophy Meta | Lover Fighter Fitness Training Program",
    description:
      "An upper/lower split run twice a week, every exercise chosen through the four pillars of hypertrophy and progressed every week. Instant PDF download.",
    url: "https://www.loverfighterfitness.com/program",
  },
  // Unlisted game: shared by link in IG DMs, so the preview sells it.
  "/game": {
    title: "LFF Lover Fighter | Outlift Team LFF, Win a Free Tee",
    description: "Bench, squat, deadlift. 16-bit gym game from Lover Fighter Fitness. Heaviest total on the leaderboard wins a free LFF tee.",
    url: "https://www.loverfighterfitness.com/game",
    image: "https://www.loverfighterfitness.com/game/og.png?v=2026-10-02d",
  },
  // Shared by link, so the preview is the wrapping paper: it doesn't say what's inside.
  "/christmas": {
    title: "There's a present here for you",
    description: "From Levi at Lover Fighter Fitness. Tap to open it.",
    url: "https://www.loverfighterfitness.com/christmas",
    image: "https://www.loverfighterfitness.com/christmas/og.png?v=1",
  },
  "/calculator": {
    title: "Macro Calculator | Lover Fighter Fitness",
    description:
      "Work out your calories and macros for fat loss, maintenance or building muscle. Free calculator from Lover Fighter Fitness.",
    url: "https://www.loverfighterfitness.com/calculator",
  },
  ...Object.fromEntries(
    localPages.map(p => [
      p.path,
      { title: p.title, description: p.description, url: `https://www.loverfighterfitness.com${p.path}` },
    ])
  ),
  [LEARN_INDEX.path]: {
    title: LEARN_INDEX.title,
    description: LEARN_INDEX.description,
    url: `https://www.loverfighterfitness.com${LEARN_INDEX.path}`,
  },
  ...Object.fromEntries(
    articles.map(a => [
      `/learn/${a.slug}`,
      { title: a.title, description: a.description, url: `https://www.loverfighterfitness.com/learn/${a.slug}` },
    ])
  ),
};

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function withRouteMeta(html: string, meta: RouteMeta) {
  const title = escapeAttr(meta.title);
  const description = escapeAttr(meta.description);
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?title" content=")[^"]*"/g, `$1${title}"`)
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?description" content=")[^"]*"/g, `$1${description}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${meta.url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${meta.url}"`)
    .replace(/\s*<link rel="preload" as="image" href="\/hero.jpg"[^>]*>/, "");
  if (meta.image) {
    out = out.replace(/(<meta (?:name|property)="(?:og|twitter):image" content=")[^"]*"/g, `$1${meta.image}"`);
  }
  return out;
}
