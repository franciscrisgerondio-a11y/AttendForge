"""Exercise the real hosted generator, including cache misses and offline recovery."""

import sys, os, threading, time, zipfile, json
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

site = Path(sys.argv[1]).resolve()
os.chdir(site)
requests = []
faults = ["corrupt", "interrupt"]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header(
            "Content-Security-Policy",
            Path("_headers").read_text().splitlines()[1].split(": ", 1)[1].strip(),
        )
        super().end_headers()

    def do_GET(self):
        if self.path.startswith("/export-template.json"):
            requests.append(self.path)
            if faults:
                if faults.pop(0) == "interrupt":
                    self.close_connection = True
                    self.send_error(503)
                else:
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"{}")
                return
        super().do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://127.0.0.1:" + str(server.server_port) + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ["CHROME"], args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 1420, "height": 920})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_selector(".afWatch")
    page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    assert not requests
    page.goto(url + "#advanced")

    def review():
        page.get_by_text("Attendance trend").first.wait_for()
        for key, value in [
            ("Institution", "Arc Club"),
            ("Google account", "operator@example.org"),
            ("Full name", "Test Owner"),
        ]:
            page.get_by_label(key, exact=True).first.fill(value)
        page.locator(".steps").get_by_role(
            "button", name="Review & export", exact=True
        ).click()

    review()
    page.get_by_role("button", name="Retry", exact=True).wait_for()
    assert len(requests) == 2
    page.get_by_role("button", name="Retry", exact=True).click()
    page.get_by_text("Export files ready offline.", exact=True).wait_for()

    def export():
        start = time.perf_counter()
        with page.expect_download() as event:
            page.get_by_role("button", name="Generate tracker ZIP", exact=True).click()
        with zipfile.ZipFile(event.value.path()) as z:
            assert z.testzip() is None
            template = json.loads(Path("export-template.json").read_text())
            for key in [
                "dist/app.js",
                "worker.mjs",
                "source/src/builder.jsx",
                "START-HERE.html",
                "setup.mjs",
            ]:
                assert z.read(key).decode() == template[key]
            assert b"Arc Club" in z.read("dist/school.json")
            assert b"operator@example.org" in z.read("private/settings.json")
            assert all(
                b"operator@example.org" not in z.read(n)
                for n in z.namelist()
                if n.startswith("dist/")
            )
            assert b"@font-face" in z.read("dist/app.css") or b"font-family" in z.read(
                "dist/app.css"
            )
            print(
                "Generated",
                len(z.namelist()),
                "entries in",
                round(time.perf_counter() - start, 2),
                "seconds",
            )

    export()
    page.context.set_offline(True)
    page.reload()
    review()
    page.get_by_text("Export files ready offline.", exact=True).wait_for()
    export()
    assert len(requests) == 3 and not errors, errors
    print("Hosted export recovery and offline reload passed")
