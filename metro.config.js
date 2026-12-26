// Metro (the app's bundler) with the website (web/, its own Next.js project) left out, so its
// node_modules and build output are never crawled or bundled into the app.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const website = new RegExp(`^${escape(path.join(__dirname, 'web'))}[\\\\/].*`);
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], website);

module.exports = config;
