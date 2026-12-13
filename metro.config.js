const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "@expo/vector-icons") {
    return {
      filePath: path.resolve(__dirname, "utils/expoVectorIconsShim.js"),
      type: "sourceFile",
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

// Exclude E2E test results, HTML fixtures, Playwright reports, and Android build output from Metro file watcher
config.resolver.blockList = [
  /[/\\]test-results[/\\].*/,
  /[/\\]playwright-report[/\\].*/,
  /[/\\]utils[/\\]e2e[/\\]fixtures[/\\].*/,
  /[/\\]android[/\\]app[/\\]build[/\\].*/,
  /[/\\]android[/\\](?:\.gradle|build)[/\\].*/,
  /[/\\]casediary-web[/\\].*/,
];

module.exports = config;
