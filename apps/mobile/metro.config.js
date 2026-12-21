const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Watch workspace packages but keep projectRoot as the server root
config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

config.resolver.blockList = [
  /node_modules\/.*_pacquet-stage_.*/,
];

// Fix web bundle path: strip /apps/mobile/ prefix from bundle requests
config.server = config.server || {};
const originalEnhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metroMiddleware, server) => {
  const base = originalEnhanceMiddleware
    ? originalEnhanceMiddleware(metroMiddleware, server)
    : metroMiddleware;
  return (req, res, next) => {
    if (req.url && req.url.startsWith("/apps/mobile/")) {
      req.url = req.url.replace("/apps/mobile/", "/");
    }
    return base(req, res, next);
  };
};

module.exports = config;
