from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import threading, os
from pathlib import Path
import sys

task, site, output = sys.argv[1:]
os.chdir(site)


class H(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header(
            "Content-Security-Policy",
            open("_headers").readlines()[1].split(": ", 1)[1].strip(),
        )
        super().end_headers()

    def do_GET(self):
        if self.path in ("/web-cinema.mp4", "/web-vertical.mp4"):
            with open("." + self.path, "rb") as f:
                size = os.fstat(f.fileno()).st_size
                ranged = self.headers.get("Range")
                start = int(ranged.split("=")[1].split("-")[0]) if ranged else 0
                self.send_response(206 if ranged else 200)
                self.send_header("Content-Type", "video/mp4")
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Length", str(size - start))
                if ranged:
                    self.send_header("Content-Range", f"bytes {start}-{size-1}/{size}")
                self.end_headers()
                f.seek(start)
                try:
                    self.wfile.write(f.read())
                except OSError:
                    pass
                return
        if self.path == "/config.js":
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript")
            self.end_headers()
            self.wfile.write(
                b'window.AF_CONFIGURATION={apiKey:"test",projectId:"localtest",appId:"test",authDomain:"localtest.firebaseapp.com"}'
            )
            return
        super().do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])

    url = "http://127.0.0.1:" + str(server.server_port) + "/"
    print("Chromium", b.version)
    if task == "compare":
        p = b.new_page(reduced_motion="reduce", color_scheme="light")
        p.goto(url)
        p.wait_for_selector(".passLooks")
        p.evaluate("document.fonts.ready")
        for i, (w, h) in enumerate(
            [
                (390, 844),
                (1280, 844),
                (320, 568),
                (768, 1024),
                (844, 390),
                (359, 740),
                (361, 740),
                (379, 740),
                (381, 740),
                (599, 900),
                (601, 900),
                (759, 940),
                (761, 940),
                (989, 850),
                (991, 850),
                (1920, 1080),
            ]
        ):
            p.set_viewport_size(dict(width=w, height=h))
            for j in range(6 if i < 2 else 1):
                if j in [3] or (j == 0 and i in [1, 2]):
                    p.locator(".afMode").first.evaluate("e=>e.click()")
                p.locator(".passLooks button").nth(
                    (j + i * 3) % 3 if i < 2 else i % 3
                ).evaluate("e=>e.click()")
                p.evaluate(
                    "async()=>{window.scrollTo(0,0);await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}"
                )
                print(
                    task,
                    w,
                    j,
                    p.locator(".passLooks [aria-pressed=true]").inner_text(),
                    p.evaluate("document.documentElement.scrollWidth"),
                )
                p.screenshot(path=f"{output}/{w}-{j}.png", animations="disabled")
        print("compare passed")
    if task == "player":
        for w, H in [(390, 844), (1280, 844), (320, 568), (768, 1024), (844, 390)]:
            p = b.new_page(viewport=dict(width=w, height=H))
            p.set_default_timeout(30000)
            req = []
            err = []
            p.on("pageerror", lambda e: err.append(str(e)))
            p.on("request", lambda r: req.append(r.url) if ".mp4" in r.url else None)
            p.goto(url)
            p.locator(".afMode").first.click()
            p.wait_for_timeout(850)
            print(w, req, err, p.evaluate("document.documentElement.scrollWidth"))
            assert (
                not req
                and p.locator(".passDemo").count() == 1
                and p.title() == "AttendForge"
            )
            p.locator(".afWatch").click()
            p.wait_for_function(
                "()=>document.querySelector('.afTheater video').currentTime>.4"
            )
            assert (
                all(
                    x.endswith("web-vertical.mp4" if H > w else "web-cinema.mp4")
                    for x in req
                )
                and req
            )
            print(req[0], p.locator(".afScreen").bounding_box())
            p.get_by_title("Pause video", exact=True).click()
            p.locator(".afFilmBar input").evaluate(
                "e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,22);e.dispatchEvent(new Event('input',{bubbles:true}))}"
            )
            p.get_by_title("Mute", exact=True).click()
            p.wait_for_timeout(250)
            if w == 1280:
                p.get_by_title("Fullscreen", exact=True).click()
                p.wait_for_function("()=>!!document.fullscreenElement")
                p.get_by_title("Exit fullscreen", exact=True).click()
            p.keyboard.press("Escape")
            p.wait_for_function(
                "()=>!document.querySelector('video').currentSrc && document.activeElement.classList.contains('afWatch')"
            )
            print(
                "closed",
                p.evaluate(
                    "[document.activeElement.className,document.querySelector('video').currentSrc]"
                ),
                err,
            )
            assert not err and p.locator("dialog[open]").count() == 0
            assert p.evaluate('!document.querySelector("video").currentSrc')
            p.locator(".afWatch").click()
            p.get_by_title("Close video", exact=True).click()
            p.wait_for_selector(".afTheater", state="hidden")
            p.close()
        p = b.new_page(viewport={"width": 1280, "height": 844})
        p.goto(url)
        p.wait_for_selector(".passDemo")
        assert p.locator(".passCount b").inner_text() == "47 / 50"
        p.locator(".playPass").click()
        assert p.locator(".passDemo").get_attribute("data-running") == "false"
        p.locator(".playPass").click()
        p.wait_for_function(
            "()=>document.querySelector('.passCount b').innerText==='48 / 50'",
            timeout=18000,
        )
        p.locator(".afWatch").click()
        p.wait_for_function(
            "()=>document.querySelector('.passDemo').dataset.running==='false' && document.querySelector('video').currentTime>0"
        )
        p.evaluate(
            "document.querySelector('video').currentTime=document.querySelector('video').duration-0.25"
        )
        p.wait_for_function("()=>document.querySelector('video').ended")
        p.locator('[title="Play video"],[title="Replay video"]').click()
        p.wait_for_function(
            "()=>document.querySelector('video').currentTime<3 && !document.querySelector('video').paused"
        )
        p.keyboard.press("Escape")
        p.wait_for_function(
            "()=>document.querySelector('.passDemo').dataset.running==='true'"
        )
        print("Demo, pause/resume, player exclusion and replay passed")
        print("player passed")
    if task == "offline":
        p = b.new_page()
        p.on("pageerror", lambda e: print(e))
        media = []
        p.on("request", lambda r: media.append(r.url) if ".mp4" in r.url else None)
        p.goto(url)
        p.wait_for_selector(".afWatch")
        p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        print("startup media", media)
        print(
            p.evaluate(
                "caches.keys().then(async keys=> (await (await caches.open(keys[0])).keys()).map(r=>r.url))"
            )
        )
        p.context.set_offline(True)
        p.reload()
        p.wait_for_selector(".afWelcome", timeout=20000)
        assert (
            not media
            and p.locator(".afWatch").is_disabled()
            and not p.locator(".afTheater video").evaluate("v=>v.currentSrc")
        )
        p.get_by_text("Use on this device", exact=True).click()
        p.wait_for_selector(".startHero", timeout=20000)
        print("offline ok")
        print("offline passed")
