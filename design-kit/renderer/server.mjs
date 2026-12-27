import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const kitRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.PORT ?? 4176);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

createServer(async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405);
    res.end();
    return;
  }
  try {
    let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (pathname === "/" || pathname === "/renderer") {
      res.writeHead(302, { Location: "/renderer/" });
      res.end();
      return;
    }
    if (pathname === "/renderer/") pathname = "/renderer/index.html";
    const type = types[extname(pathname)];
    if (!type || pathname.includes("\\") || pathname.split("/").some((p) => p.startsWith("."))) {
      throw new Error("Unknown resource");
    }
    const filePath = resolve(kitRoot, "." + pathname);
    if (filePath !== kitRoot && !filePath.startsWith(kitRoot + sep)) {
      throw new Error("Forbidden");
    }
    const body = await readFile(filePath);
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(port, "127.0.0.1", function () {
  console.log("NeoTalkie 160x128 Pixel Renderer  http://127.0.0.1:" + this.address().port);
});
