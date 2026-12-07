
const fs = require("fs");
const path = require("path");

const root = __dirname;
const out = path.join(root, "dist");

// Remove old build
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "vendor"), { recursive: true });

// Copy main website files
const websiteFiles = [
  "index.html",
  "app.js",
  "style.css"
];

for (const file of websiteFiles) {
  const source = path.join(root, file);

  if (!fs.existsSync(source)) {
    throw new Error(`Missing required file: ${file}`);
  }

  fs.copyFileSync(source, path.join(out, file));
}

// Copy Shaka Player and HLS.js
const libraries = [
  [
    "node_modules/shaka-player/dist/shaka-player.compiled.js",
    "vendor/shaka-player.compiled.js"
  ],
  [
    "node_modules/hls.js/dist/hls.min.js",
    "vendor/hls.min.js"
  ]
];

for (const [source, destination] of libraries) {
  const src = path.join(root, source);
  const dest = path.join(out, destination);

  if (!fs.existsSync(src)) {
    throw new Error(`Missing library: ${source}`);
  }

  fs.copyFileSync(src, dest);
}

console.log("StreamDeck build completed successfully!");
