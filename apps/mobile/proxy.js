// Proxy that fixes Metro monorepo web bundle path.
// Metro serves HTML with /apps/mobile/index.ts.bundle but that URL IS correct for Metro.
// The browser must request /apps/mobile/index.ts.bundle — Metro needs the prefix to resolve the file.
// So we ONLY fix the HTML to use the correct port (8084->8081 passthrough keeps paths intact).
// Run: node proxy.js  → open http://localhost:8084

const http = require("http");

const METRO_PORT = 8081;
const PROXY_PORT = 8084;

const server = http.createServer((req, res) => {
  const options = {
    hostname: "localhost",
    port: METRO_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${METRO_PORT}` },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    const contentType = proxyRes.headers["content-type"] || "";
    const isHtml = contentType.includes("text/html");

    if (isHtml) {
      let body = "";
      proxyRes.setEncoding("utf8");
      proxyRes.on("data", (chunk) => { body += chunk; });
      proxyRes.on("end", () => {
        // The bundle URL in HTML points to Metro (8081), but browser is on 8084.
        // Keep /apps/mobile/ path — Metro needs it. Just serve as-is since proxy handles routing.
        // No path rewriting needed: browser requests /apps/mobile/... → proxy forwards to Metro as-is.
        const headers = { ...proxyRes.headers };
        headers["content-length"] = Buffer.byteLength(body);
        delete headers["transfer-encoding"];
        res.writeHead(proxyRes.statusCode, headers);
        res.end(body);
      });
    } else {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    }
  });

  proxyReq.on("error", (err) => {
    res.writeHead(502);
    res.end("Metro not ready: " + err.message);
  });

  req.pipe(proxyReq);
});

server.listen(PROXY_PORT, () => {
  console.log(`Proxy running at http://localhost:${PROXY_PORT}`);
  console.log(`Forwarding to Metro at http://localhost:${METRO_PORT}`);
});
