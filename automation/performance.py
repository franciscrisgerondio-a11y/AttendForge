"""Paired mobile route measurements against two extracted Cloud packages."""

import gzip, threading, json, os, statistics, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse

rounds = int(sys.argv[4]) if len(sys.argv) > 4 else 10
paths = [Path(x) for x in sys.argv[1:3]]


def serve(site):
    assets = {}
    for name in [
        "builder.js",
        "auth.js",
        "app.css",
        "index.html",
        "install.js",
        "icon.png",
        "manifest.webmanifest",
    ]:
        data = (site / name).read_bytes()
        if name == "auth.js":
            data += b""";if(location.hash==='#shared')window.afHosted={ready:async()=>{},auth:{currentUser:{uid:'demo',email:'demo@example.org',getIdToken:async()=>'test'}}}"""
        assets["/" + name] = gzip.compress(data, 6)
    assets["/config.js"] = gzip.compress(
        Path("automation/fixture/site/config.js").read_bytes(), 6
    )

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            self.rfile.read(int(self.headers.get("Content-Length", 0)))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(
                b'{"theme":{"title":"Club"},"data":{"items":[],"allowed":true,"full":false}}'
            )

        def do_GET(self):
            key = urlparse(self.path).path
            if key == "/":
                key = "/index.html"
            if key not in assets:
                self.send_error(404)
                return
            if self.headers.get("If-None-Match") == '"fixture"':
                self.send_response(304)
                self.end_headers()
                return
            data = assets[key]
            self.send_response(200)
            self.send_header(
                "Content-Type",
                {
                    "html": "text/html",
                    "css": "text/css",
                    "js": "text/javascript",
                    "png": "image/png",
                    "webmanifest": "application/manifest+json",
                }[key.split(".")[-1]],
            )
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("ETag", '"fixture"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return "http://127.0.0.1:" + str(server.server_port) + "/"


urls = list(map(serve, paths))
routes = {
    "Welcome": "",
    "Workspace": "#shared",
    "Tracker sign-in": "#t=robotics",
    "Invitation": "#t=robotics&invite=" + "x" * 50,
    "Pass sign-in": "#guest=club&pass=key",
}
samples = []


def run(browser, index, label):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, service_workers="block"
    )
    page = ctx.new_page()
    session = ctx.new_cdp_session(page)
    session.send("Network.enable")
    session.send(
        "Network.emulateNetworkConditions",
        dict(
            offline=False,
            latency=65,
            downloadThroughput=1500000,
            uploadThroughput=500000,
        ),
    )
    page.add_init_script(
        """window.blocking=0
    new PerformanceObserver(list=>{for(const task of list.getEntries())window.blocking+=Math.max(0,task.duration-50)}).observe({type:'longtask',buffered:true})
    window.lcp=0;new PerformanceObserver(list=>{window.lcp=list.getEntries().at(-1).startTime}).observe({type:'largest-contentful-paint',buffered:true})
    new MutationObserver((records,obs)=>{if([...document.querySelectorAll('button:not(:disabled)')].some(b=>b.innerText.trim()===(location.hash==='#shared'?'Create tracker':'Continue with Google') && b.offsetWidth)){window.readyMs=performance.now();obs.disconnect()}}).observe(document,{childList:true,attributes:true,subtree:true})"""
    )
    for mode in ("cold", "repeat"):
        if mode == "cold":
            page.goto(urls[index] + routes[label])
        else:
            page.reload()
        page.wait_for_function("()=>window.readyMs>0")
        page.wait_for_timeout(160)
        info = page.evaluate(
            """()=>({ms:Math.round(readyMs),blockingMs:Math.round(window.blocking),lcp:Math.round(lcp),bytes:performance.getEntriesByType('resource').reduce((a,r)=>a+r.encodedBodySize,0),unexpected:performance.getEntriesByType('resource').filter(r=>/export-template|mp4/.test(r.name)).length})"""
        )
        assert info["unexpected"] == 0
        info.update(route=label, build=index, mode=mode)
        assert info["blockingMs"] >= 0 and info["ms"] > 0
        samples.append(info)
    ctx.close()


# Dedicated browser sessions keep the network profiles independent. Alternate build order.
def measure(group):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ["CHROME"], args=["--no-sandbox"]
        )
        for r in range(rounds):
            for label in group:
                for i in [r % 2, 1 - r % 2]:
                    run(browser, i, label)
            print(group[0], "round", r + 1, flush=True)
        browser.close()


from concurrent.futures import ThreadPoolExecutor

with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(measure, [list(routes)[::2], list(routes)[1::2]]))
summary = []
for label in routes:
    for mode in ["cold", "repeat"]:
        rows = [
            {
                k: statistics.median(
                    s[k]
                    for s in samples
                    if s["route"] == label and s["mode"] == mode and s["build"] == i
                )
                for k in ["ms", "lcp", "blockingMs", "bytes"]
            }
            for i in [0, 1]
        ]
        summary.append(
            dict(
                route=label,
                mode=mode,
                previous=rows[0],
                candidate=rows[1],
                improvement=round(100 * (1 - rows[1]["ms"] / rows[0]["ms"]), 1),
            )
        )
Path(sys.argv[3]).write_text(
    json.dumps(dict(summary=summary, samples=samples), indent=2)
)
print("Mobile measurements complete")
