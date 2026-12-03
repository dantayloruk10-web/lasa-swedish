// The runtime (transformers.js + onnxruntime-web, Apache-2.0/MIT) is fetched once from jsDelivr at download time and kept in Cache API. Offline Swedish speech-to-text (KBLab/kb-whisper-tiny, Apache-2.0) via transformers.js + onnxruntime-web (WASM).
const MODEL = "KBLab/kb-whisper-tiny";
const CDN = "https://cdn.jsdelivr.net/npm/";
const LIBS = {
  tf:   CDN + "@huggingface/transformers@4.3.2/dist/transformers.min.js",
  mjs:  CDN + "onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort-wasm-simd-threaded.mjs",
  wasm: CDN + "onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort-wasm-simd-threaded.wasm"
};
export const LIB_CACHE = "lasa-stt-lib-v1";
let tf = null, pipe = null; const blobUrls = {};
async function libUrl(k, type){
  if(blobUrls[k]) return blobUrls[k];
  const c = await caches.open(LIB_CACHE); let r = await c.match(LIBS[k]);
  if(!r){ const f = await fetch(LIBS[k]); if(!f.ok) throw new Error("runtime download " + f.status); await c.put(LIBS[k], f.clone()); r = f; }
  const blob = await r.blob(); return blobUrls[k] = URL.createObjectURL(new Blob([blob], {type}));
}
async function lib(){
  if(tf) return tf;
  tf = await import(await libUrl("tf", "text/javascript"));
  const env = tf.env; env.allowLocalModels = false; env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = {mjs: await libUrl("mjs", "text/javascript"), wasm: await libUrl("wasm", "application/wasm")};
  env.backends.onnx.wasm.numThreads = 1;
  return tf;
}
export async function modelCached(){
  try { if(!(await caches.has("transformers-cache")) || !(await caches.has(LIB_CACHE))) return false;
    const c = await caches.open("transformers-cache"); const ks = await c.keys();
    return ks.some(k => /decoder_model_merged_q4\.onnx/.test(k.url)) && ks.some(k => /encoder_model_q4\.onnx/.test(k.url)); } catch(e){ return false; }
}
export async function cacheBytes(){ let n = 0; try { for(const name of ["transformers-cache", LIB_CACHE]){ if(!(await caches.has(name))) continue; const c = await caches.open(name); for(const r of await c.keys()){ const res = await c.match(r); const b = await res.clone().blob(); n += b.size; } } } catch(e){} return n; }
export async function removeModel(){ pipe = null; await caches.delete("transformers-cache"); await caches.delete(LIB_CACHE); }
export async function download(onProgress){
  onProgress && onProgress({status:"lib", pct: 1});
  await lib();
  onProgress && onProgress({status:"lib", pct: 10});
  await load(onProgress);
}
export async function load(onProgress){
  if(pipe) return pipe;
  const t = await lib(); const files = {};
  pipe = await t.pipeline("automatic-speech-recognition", MODEL, {device:"wasm", dtype:{encoder_model:"q4", decoder_model_merged:"q4"},
    progress_callback: p => { if(!onProgress) return; if(p.status==="progress" && p.file){ files[p.file] = p; let tot=0, ld=0; Object.values(files).forEach(f=>{ tot+=f.total||0; ld+=f.loaded||0; }); onProgress({status:"model", pct: tot? 10+Math.round(90*ld/tot):10, loaded:ld, total:tot}); } } });
  return pipe;
}
export async function transcribe(float32, sr){
  const p = await load();
  const out = await p(float32, {language:"swedish", task:"transcribe"});
  return (out && out.text || "").trim();
}
