// Runs the addon on a computer for testing. Hosting uses worker.js directly.
import http from "node:http";
import { VERSION } from "./labels.js";
import { handle } from "./worker.js";

const port = Number(process.env.PORT) || 7010;
const allowHttp = process.env.ALLOW_HTTP === "1";

http
  .createServer(async (req, res) => {
    try {
      const request = new Request(`http://${req.headers.host || "localhost"}${req.url}`, { method: req.method });
      const response = await handle(request, { allowHttp });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(500).end();
    }
  })
  .listen(port, "127.0.0.1", () => console.log(`Koemoji ${VERSION} at http://127.0.0.1:${port}`));
