import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const staticPath =
  process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public")
    : path.resolve(__dirname, "..", "dist", "public");

const mimeTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const server = createServer((request, response) => {
  const url = new URL(request.url || "/", "http://localhost");
  const relativePath = path
    .normalize(decodeURIComponent(url.pathname))
    .replace(/^(\.\.[/\\])+/, "")
    .replace(/^[/\\]+/, "");
  const requestedFile = path.join(staticPath, relativePath === "" ? "index.html" : relativePath);
  const filePath = existsSync(requestedFile) ? requestedFile : path.join(staticPath, "index.html");
  const extension = path.extname(filePath);

  response.setHeader("Content-Type", mimeTypes[extension] || "application/octet-stream");
  createReadStream(filePath)
    .on("error", () => {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
    })
    .pipe(response);
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
  console.log(`Server running on http://localhost:${port}/`);
});
