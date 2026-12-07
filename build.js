const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "dist");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "vendor"), { recursive: true });
fs.cpSync(path.join(root, "public"), out, { recursive: true });
const copies = [
  [path.join(root, "node_modules/shaka-player/dist/shaka-player.compiled.js"), path.join(out, "vendor/shaka-player.compiled.js")],
  [path.join(root, "node_modules/hls.js/dist/hls.min.js"), path.join(out, "vendor/hls.min.js")]
];
for (const [src, dest] of copies) {
  if (!fs.existsSync(src)) throw new Error("Required player library file not found: " + src);
  fs.copyFileSync(src, dest);
}
console.log("Built StreamDeck into dist/ with local Shaka Player and HLS.js assets.");
