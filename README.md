# StreamDeck — Free browser-first Render build

This project is designed for **Render Static Site** hosting. It does not need a Node web server at runtime. The build step copies Shaka Player and HLS.js into `dist/vendor`, so the player libraries are served from the same site rather than fetched from a CDN at playback time.

## Deploy to Render (free static site)

1. Download and unzip this project.
2. Push the contents of this folder to a GitHub repository (the `package.json`, `scripts/`, and `public/` folders must be at the repository root).
3. In Render, choose **New → Static Site** and connect that repository.
4. Configure:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
5. Deploy. Render serves the generated static files over HTTPS.

Static sites are the best fit for a free browser-only player because they do not need an always-running server process. Render's free static hosting availability/limits can change; check the current Render plan page before relying on it.

## Included

- Shaka Player (primary engine for DASH and supported HLS)
- HLS.js fallback for HLS where Media Source Extensions are available
- Native HTML5 fallback for direct browser-supported media and native HLS
- Quality selection, playback speed, Picture-in-Picture, fullscreen
- Local browser playlist and recent history
- External WebVTT subtitle track
- Shaka ClearKey configuration using a legitimate KID/key pair
- Widevine / PlayReady license URL configuration (requires a valid authorized license server and compatible browser/device)
- Custom request headers for Shaka/HLS.js requests where browser rules permit them
- Compatibility and error status indicators

## Important browser limitations

- Browser playback depends on codecs installed/supported by the browser/device. Android FFmpeg JNI libraries from an APK cannot be reused by this browser application.
- Browsers prohibit JavaScript from setting certain headers, including `User-Agent`, `Referer`, `Origin`, `Cookie`, `Host` and `Content-Length`. The player explicitly rejects those header overrides. Browser-managed cookies/credentials still require correct server CORS configuration.
- The stream/manifest/segments/subtitles/license server must allow cross-origin requests (CORS). For credentialed CORS, the server must return a specific allowed origin and `Access-Control-Allow-Credentials: true`; wildcard `*` is not valid with credentials.
- Shaka Player supports DASH and HLS in supported configurations. HLS.js is used as an HLS fallback. SmoothStreaming is not implemented in this browser build.
- RTSP and RTMP are not directly playable by standard browser `<video>` elements. They need a separate gateway that republishes them as HLS, DASH or WebRTC. A Render Static Site cannot run FFmpeg or MediaMTX.
- FFmpeg transcoding, Android Media3, native RTSP/RTMP extensions and proprietary Android features are not included. No DRM bypass, key extraction, proxying or access-control circumvention is provided.
- ClearKey is supported only for content where you are authorized to use the provided key pair. Widevine/PlayReady require the content provider's license service and compatible browser DRM implementation.
- The playlist/history is stored in browser localStorage and is not synced between devices.

## Local test

```bash
npm install
npm run build
```

Then serve the `dist/` folder with any static file server and open the returned local URL. Do not open `public/index.html` directly as a `file://` URL because local script paths and browser security restrictions may behave differently.

## APK inspection boundary

The uploaded Android package contains Android Media3/ExoPlayer references for DASH, HLS, RTSP and SmoothStreaming; FFmpeg JNI and other native decoder libraries; an RTMP extension; ClearKey utility references; and a local stream database schema containing URL, cookie, referer, origin, DRM license, User-Agent and DRM schema fields. Those are Android-app findings, not proof that all these protocols or headers can work in a browser. This web edition implements browser-compatible equivalents only.
