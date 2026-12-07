(() => {
"use strict";
const $ = id => document.getElementById(id);
const video = $("video");
let shakaPlayer = null, hlsPlayer = null, activeEngine = "none";
let playlist = readStore("sd2_playlist", []), history = readStore("sd2_history", []);
function readStore(k,f){try{return JSON.parse(localStorage.getItem(k)) ?? f}catch{return f}}
function writeStore(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function status(msg,kind=""){const el=$("status");el.textContent=msg;el.className="status "+kind}
function validUrl(v){try{const u=new URL(v);return ["http:","https:"].includes(u.protocol)}catch{return false}}
function parseHeaders(){
 const out={}; const lines=$("headers").value.split(/\r?\n/);
 for(const line of lines){if(!line.trim())continue;const p=line.indexOf(":");if(p<1)throw new Error("Invalid header line: "+line);const k=line.slice(0,p).trim(),v=line.slice(p+1).trim();if(/^(user-agent|referer|origin|cookie|host|content-length)$/i.test(k))throw new Error(k+" is controlled/forbidden by the browser and cannot be overridden.");out[k]=v}
 return out;
}
function drmConfig(){
 const mode=$("drmSystem").value, cfg={};
 if(mode==="none")return cfg;
 if(mode==="clearkey"){
   const kid=$("kid").value.trim().replace(/-/g,"").toLowerCase(),key=$("clearkey").value.trim().replace(/-/g,"").toLowerCase();
   if(!/^[0-9a-f]{32}$/.test(kid)||!/^[0-9a-f]{32}$/.test(key))throw new Error("ClearKey needs a 32-character hexadecimal KID and key.");
   cfg.clearKeys={[kid]:key}; return {drm:{clearKeys:cfg.clearKeys}};
 }
 const license=$("licenseUrl").value.trim();if(!validUrl(license))throw new Error("Enter a valid authorized DRM license URL.");
 const system=mode==="widevine"?"com.widevine.alpha":"com.microsoft.playready";
 return {drm:{servers:{[system]:license}}};
}
function cleanup(){
 if(shakaPlayer){try{shakaPlayer.destroy()}catch{} shakaPlayer=null}
 if(hlsPlayer){try{hlsPlayer.destroy()}catch{} hlsPlayer=null}
 video.pause();video.removeAttribute("src");video.querySelectorAll("track").forEach(t=>t.remove());video.load();activeEngine="none";
}
function addToHistory(url){history=[url,...history.filter(x=>x!==url)].slice(0,15);writeStore("sd2_history",history);renderLists()}
function classify(url){if(/\.mpd(?:$|[?#])/i.test(url))return "dash";if(/\.m3u8(?:$|[?#])/i.test(url))return "hls";if(/\.ism(?:\/manifest)?(?:$|[?#])/i.test(url))return "smoothstreaming";if(/\.mp4|\.webm|\.m4v|\.ogv/i.test(url))return "direct";return "unknown"}
async function load(){
 const url=$("streamUrl").value.trim();if(!validUrl(url)){status("Please enter a valid HTTP(S) stream URL.", "bad");return}
 let headers, drm;try{headers=parseHeaders();drm=drmConfig()}catch(e){status(e.message,"bad");return}
 cleanup();$("placeholder").classList.add("hidden");addToHistory(url);status("Preparing playback…");
 const type=classify(url), preferred=$("engine").value;
 const useShaka=preferred==="shaka"||preferred==="auto";
 const useHls=preferred==="hls"||(preferred==="auto"&&type==="hls");
 if(type==="smoothstreaming"){status("SmoothStreaming is not supported by this browser build. Convert upstream to HLS or DASH.","bad");$("placeholder").classList.remove("hidden");return}
 if(useShaka && window.shaka && (type==="dash"||type==="hls"||preferred==="shaka")){
   try{
     shaka.polyfill.installAll();
     if(!shaka.Player.isBrowserSupported())throw new Error("Shaka reports this browser is not supported.");
     shakaPlayer=new shaka.Player(video);activeEngine="shaka";
     shakaPlayer.configure({streaming:{retryParameters:{maxAttempts:3,baseDelay:500,backoffFactor:1.5,fuzzFactor:.5}},...drm});
     shakaPlayer.getNetworkingEngine().registerRequestFilter((requestType,request)=>{
       Object.entries(headers).forEach(([k,v])=>request.headers[k]=v);
       if($("credentials").checked)request.allowCrossSiteCredentials=true;
     });
     shakaPlayer.addEventListener("error",ev=>{const d=ev.detail||{};status("Shaka playback error "+(d.code||"")+(d.message?": "+d.message:""),"bad")});
     await shakaPlayer.load(url);status("Loaded with Shaka Player.","good");fillQualityShaka();try{await video.play()}catch{}return;
   }catch(e){if(shakaPlayer){try{await shakaPlayer.destroy()}catch{}shakaPlayer=null}activeEngine="none";if(preferred==="shaka"){status("Shaka could not load this stream: "+e.message,"bad");$("placeholder").classList.remove("hidden");return}status("Shaka unavailable for this source; trying compatible fallback…")}
 }
 if((useHls||preferred==="auto") && type==="hls" && window.Hls && Hls.isSupported()){
   try{
     hlsPlayer=new Hls({enableWorker:true, xhrSetup:(xhr)=>{Object.entries(headers).forEach(([k,v])=>xhr.setRequestHeader(k,v));}});
     activeEngine="hls";hlsPlayer.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)status("HLS.js error: "+d.details+". Check URL, CORS and stream availability.","bad")});
     hlsPlayer.on(Hls.Events.MANIFEST_PARSED,()=>{fillQualityHls();status("Loaded with HLS.js.","good");video.play().catch(()=>{})});
     hlsPlayer.loadSource(url);hlsPlayer.attachMedia(video);return;
   }catch(e){status("HLS.js failed: "+e.message,"bad")}
 }
 if(preferred==="hls" && type!=="hls"){status("HLS.js mode expects an HLS .m3u8 source.","bad");$("placeholder").classList.remove("hidden");return}
 // Native direct media / native HLS. Custom headers and custom DRM cannot be applied to native video requests.
 if(Object.keys(headers).length && preferred==="native"){status("Native HTML5 mode cannot attach custom request headers; continuing without them.")}
 if(Object.keys(drm).length){status("This browser's native playback path cannot apply the configured Shaka DRM settings.","bad");$("placeholder").classList.remove("hidden");return}
 video.src=url;video.load();activeEngine="native";
 video.play().then(()=>status("Playing with native HTML5 video.","good")).catch(()=>status("Source assigned to native player. Press Play; codec, CORS and server response may prevent playback."));
}
function fillQualityShaka(){
 const sel=$("quality");sel.innerHTML='<option value="auto">Auto</option>';
 if(!shakaPlayer)return;
 try{const tracks=shakaPlayer.getVariantTracks();const seen=new Set();tracks.forEach(t=>{if(t.height&&!seen.has(t.height)){seen.add(t.height);const o=document.createElement("option");o.value=String(t.height);o.textContent=t.height+"p";sel.append(o)}})}catch{}
}
function fillQualityHls(){
 const sel=$("quality");sel.innerHTML='<option value="auto">Auto</option>';
 if(!hlsPlayer)return;hlsPlayer.levels.forEach((l,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=l.height?l.height+"p":Math.round(l.bitrate/1000)+" kbps";sel.append(o)});
}
$("quality").onchange=()=>{
 const v=$("quality").value;
 if(shakaPlayer){const tracks=shakaPlayer.getVariantTracks();if(v==="auto"){shakaPlayer.configure("abr.enabled",true)}else{shakaPlayer.configure("abr.enabled",false);const t=tracks.find(x=>String(x.height)===v);if(t)shakaPlayer.selectVariantTrack(t,true)}}
 if(hlsPlayer)hlsPlayer.currentLevel=v==="auto"?-1:Number(v);
};
function renderLists(){
 const make=(arr,target,isHistory)=>{target.innerHTML="";if(!arr.length){target.innerHTML='<p class="muted">'+(isHistory?"No recent streams.":"No saved streams yet.")+"</p>";return}
 arr.forEach((entry,i)=>{const url=isHistory?entry:entry.url,name=isHistory?entry:(entry.name||entry.url);const row=document.createElement("div");row.className="item";const span=document.createElement("span");span.textContent=name;span.title=url;const play=document.createElement("button");play.textContent="Play";play.onclick=()=>{$("streamUrl").value=url;load()};row.append(span,play);if(!isHistory){const del=document.createElement("button");del.textContent="×";del.title="Remove";del.onclick=()=>{playlist.splice(i,1);writeStore("sd2_playlist",playlist);renderLists()};row.append(del)}target.append(row)})};
 make(playlist,$("playlist"),false);make(history,$("history"),true);
}
$("loadBtn").onclick=load;$("playBtn").onclick=load;$("streamUrl").addEventListener("keydown",e=>{if(e.key==="Enter")load()});
$("stopBtn").onclick=()=>{cleanup();$("placeholder").classList.remove("hidden");status("Playback stopped.")};
$("speed").onchange=()=>video.playbackRate=Number($("speed").value);
$("pipBtn").onclick=async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else if(document.pictureInPictureEnabled)await video.requestPictureInPicture();else status("Picture-in-Picture is not supported here.","bad")}catch(e){status(e.message,"bad")}};
$("fullscreenBtn").onclick=async()=>{try{const box=document.querySelector(".screen");if(document.fullscreenElement)await document.exitFullscreen();else await box.requestFullscreen()}catch(e){status(e.message,"bad")}};
$("drmSystem").onchange=()=>{$("clearFields").classList.toggle("hidden",$("drmSystem").value!=="clearkey");$("licenseUrl").parentElement.classList.toggle("hidden",!("widevine"===$("drmSystem").value||"playready"===$("drmSystem").value))};
$("addSubtitle").onclick=()=>{const url=$("subtitleUrl").value.trim();if(!validUrl(url)){status("Enter a valid WebVTT URL.","bad");return}const t=document.createElement("track");t.kind="subtitles";t.label="External subtitles";t.srclang="en";t.src=url;t.default=true;video.append(t);status("Subtitle track added. Ensure the subtitle host allows CORS.","good")};
$("saveBtn").onclick=()=>{const url=$("streamUrl").value.trim();if(!validUrl(url)){status("Load a valid stream URL first.","bad");return}playlist.unshift({url,name:$("streamName").value.trim()||url});playlist=playlist.slice(0,30);writeStore("sd2_playlist",playlist);renderLists();status("Saved to this browser's local playlist.","good")};
$("clearHistory").onclick=()=>{history=[];writeStore("sd2_history",history);renderLists()};
video.addEventListener("error",()=>{if(video.error)status("Media error. Check URL, codec, CORS, authorization and browser support.","bad")});
video.addEventListener("playing",()=>status("Playing ("+activeEngine+").","good"));
video.addEventListener("waiting",()=>status("Buffering…"));
function init(){
 const shakaOk=!!window.shaka;const hlsOk=!!window.Hls&&Hls.isSupported();const nativeHls=video.canPlayType("application/vnd.apple.mpegurl")!=="";
 $("shakaState").textContent=shakaOk?"Loaded":"Unavailable";$("hlsState").textContent=hlsOk?"MSE available":"Not available";$("nativeState").textContent=nativeHls?"Available":"Not detected";$("codecState").textContent=("VideoDecoder" in window)?"Available":"Unavailable";
 $("engineStatus").textContent=shakaOk?"Player engines ready":"Engine load issue";
 $("drmSystem").dispatchEvent(new Event("change"));renderLists();
}
window.addEventListener("load",init);
})();