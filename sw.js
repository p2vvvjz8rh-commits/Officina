const CACHE="officina-shell-v1";
const ROOT=new URL("./",self.location.href);
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.add(new Request(new URL("index.html",ROOT),{cache:"reload"}));await Promise.allSettled(["icon.svg","manifest.webmanifest"].map(p=>c.add(new URL(p,ROOT))));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==ROOT.origin||!u.pathname.startsWith(ROOT.pathname)||u.searchParams.has("_check"))return;
const shell=r.mode==="navigate"&&(u.pathname===ROOT.pathname||u.pathname===ROOT.pathname+"index.html");const asset=["icon.svg","manifest.webmanifest"].some(p=>u.pathname===ROOT.pathname+p);if(!shell&&!asset)return;
e.respondWith((async()=>{const c=await caches.open(CACHE),key=new URL(shell?"index.html":u.pathname.split("/").pop(),ROOT);try{const response=await fetch(r);if(response.ok&&response.type==="basic")await c.put(key,response.clone());return response}catch(err){const cached=await c.match(key);if(cached)return cached;throw err}})())});