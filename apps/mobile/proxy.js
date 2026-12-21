// Simple proxy: rewrites /apps/mobile/... → /... and fixes index.html bundle path
const http = require("http");

const METRO_PORT = 8083;
const PROXY_PORT = 8084;

const server = http.createServer((req, res) => {
  // Fix the bundle URL in index.html responses
  let url = req.url;
  if (url.startsWith("/apps/mobile/")) {
    url = url.replace("/apps/mobile/", "/");
  }

  const options = {
    hostname: "localhost",
    port: METRO_PORT,
    path: url,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${METRO_PORT}` },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    const contentType = proxyRes.headers["content-type"] || "";

    if (contentType.includes("text/html")) {
      let body = "";
      proxyRes.setEncoding("utf8");
      proxyRes.on("data", (chunk) => (body += chunk));
      proxyRes.on("end", () => {
        // Fix bundle path in HTML
        body = body.replace(/\/apps\/mobile\/index\.ts\.bundle/g, "/index.ts.bundle");
        const headers = { ...proxyRes.headers, "content-length": Buffer.byteLength(body).toString() };
        res.writeHead(proxyRes.statusCode, headers);
        res.end(body);
      });
    } else {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    }
  });

  proxyReq.on("error", (e) => { res.writeHead(502); res.end(e.message); });
  req.pipe(proxyReq);
});

server.listen(PROXY_PORT, () => {
  console.log(`Proxy running at http://localhost:${PROXY_PORT}`);
  console.log(`Forwarding to Metro at http://localhost:${METRO_PORT}`);
});
