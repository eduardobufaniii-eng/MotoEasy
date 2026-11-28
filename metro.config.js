const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// expo-sqlite carrega o wa-sqlite.wasm no worker do web
config.resolver.assetExts.push("wasm");

module.exports = config;
