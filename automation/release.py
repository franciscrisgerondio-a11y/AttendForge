"""Build in isolation. Verification always consumes the archived bytes."""

import gzip
import sys, os, json, re, hashlib, shutil, subprocess, tempfile, zipfile, stat
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

require_debug = __debug__
if not require_debug or os.environ.get("PYTHONOPTIMIZE"):
    raise RuntimeError("Python assertions are required for browser checks")

root = Path(__file__).resolve().parents[1]
os.chdir(root)
auto = root / "automation"
policy = json.loads((auto / "policy.json").read_text())
prev = policy["previous"]
action, version = sys.argv[1:]


def require(value, reason):
    if not value:
        raise ValueError(reason)


def semver(v):
    require(re.fullmatch(r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", v), "Expected X.Y.Z")
    return tuple(map(int, v.split(".")))


def digest(b):
    return hashlib.sha256(b).hexdigest()


def sha(p):
    return digest(p.read_bytes())


def dump(path, obj):
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")


def prefix(v):
    return "AttendForge-" + v + "-"


pkg = json.loads(Path("package.json").read_text())
lock = json.loads(Path("package-lock.json").read_text())
current = pkg["version"]
require(
    semver(version) >= semver(current)
    and semver(version) > semver(prev) >= semver(policy["oldest"]),
    "Invalid release order",
)
require(
    current == lock["version"] == lock["packages"][""]["version"],
    "Inconsistent input lockfile",
)
name = prefix(version)
archive = name + "Cloud.zip"
source = name + "Source.zip"
guide = name + "Guide.html"
install = "INSTALL-" + version + ".md"
notes = (auto / "notes.md").read_text().strip()
require(notes, "Missing release notes")
docs = {
    "guide": guide,
    "install": install,
    "readme": "README.md",
    "operator": "hub/START-HERE.md",
}


def render(template):
    text = (auto / "templates" / template).read_text()
    for key, value in dict(
        VERSION=version, PREVIOUS=prev, OLDEST=policy["oldest"], NOTES=notes
    ).items():
        text = text.replace("@" + key + "@", value)
    require(not re.search(r"@[A-Z_]+@", text), "Unresolved field in " + template)
    return text


baseline = Path(os.getenv("AF_BASELINES", str(root))).resolve()
fixtures = {v: baseline / (prefix(v) + "Cloud.zip") for v in policy["fixtures"]}
for v, path in fixtures.items():
    require(
        sha(path) == policy["fixtures"][v]["sha256"], "Unexpected fixture " + str(path)
    )
for f, h in policy["media"].items():
    require(sha(root / "media" / f) == h, "Wrong video " + f)
work = root / "release" / version
stage = work / "candidate"
final = work / "verified"
logs = work / "logs" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
config = {
    "CHROME": os.getenv("CHROME") or shutil.which("chromium") or "chromium",
    "AF_BUILT": "1",
    "AF_FIXTURE": "1",
    "CI": "true",
    "TZ": "UTC",
    "NO_COLOR": "1",
    "npm_config_update_notifier": "false",
}
env = {
    k: v
    for k, v in os.environ.items()
    if not k.startswith(("AF_", "CLOUDFLARE_", "CF_"))
    and k
    not in [
        "UI9",
        "PUBLIC10",
        "ROADMAP",
        "PASS_TEST",
        "THEME_SWITCH",
        "PROOF",
        "ENGINE",
        "NODE_OPTIONS",
    ]
}
env.update(config)


def run(label, cmd, cwd, extra=None, marker=None):
    log = logs / (label + ".log")
    print(label, flush=True)
    with log.open("w") as out:
        r = subprocess.run(
            cmd,
            cwd=cwd,
            env={**env, **(extra or {})},
            stdout=out,
            stderr=subprocess.STDOUT,
            timeout=600,
        )
    text = log.read_text(errors="replace")
    require(
        r.returncode == 0 and (not marker or marker in text),
        f"{label} failed or missing results. See {log}",
    )
    return text


files = (auto / "inputs.txt").read_text().splitlines()


def inputs():
    for f in files:
        p = root / f
        require(
            p.is_file() and p.resolve() == p and root in p.parents,
            "Missing or unsafe source " + f,
        )
        yield f, p
    for d in ["hub", "src", "tests", "cloud", "media", "android", "docs", "automation"]:
        for f in (root / d).rglob("*"):
            if (
                str(f.relative_to(root)) not in docs.values()
                and f.is_file()
                and "__pycache__" not in f.parts
            ):
                require(
                    str(f.relative_to(root)) in files,
                    "Unreviewed build input " + str(f),
                )


def pack(src, dest):
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for f in sorted(src.rglob("*")):
            if f.is_file():
                info = zipfile.ZipInfo(
                    f.relative_to(src).as_posix(), (2026, 1, 1, 0, 0, 0)
                )
                info.external_attr = 0o100644 << 16
                z.writestr(info, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)


def build(src, label):
    run(
        label + "-install",
        [
            "npm",
            "ci",
            "--ignore-scripts",
            "--no-audit",
            "--no-fund",
            "--prefer-offline",
        ],
        src,
    )
    run(label, ["npm", "run", "build:hub"], src, marker="Operator package built.")


def prepare():
    dest = Path(tempfile.mkdtemp(dir=work))
    src = dest / "tree"
    out = dest / "out"
    out.mkdir()
    for f, p in inputs():
        (src / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, src / f)
    pkg["version"] = lock["version"] = lock["packages"][""]["version"] = version
    dump(src / "package.json", pkg)
    dump(src / "package-lock.json", lock)
    for k, f in docs.items():
        (src / f).write_text(render(k))
    pack(src, out / source)
    build(src, "build")
    for f in (guide, install, "AttendForge.html"):
        shutil.copyfile(src / f, out / f)
    shutil.copyfile(src / "operator/site/self-host.zip", out / archive)
    readzip(out / archive)
    with zipfile.ZipFile(out / archive) as z:
        z.extractall(out / "cloud-release")
    for path in (root / archive, final / archive):
        if path.exists():
            require(
                sha(path) == sha(out / archive),
                "Conflicting existing release " + str(path),
            )
    if stage.exists():
        stage.rename(dest / "previous-stage")
    out.rename(stage)
    print("Staged", stage, sha(stage / archive), flush=True)


def validate(data, ref):
    require(set(data) == set(policy["paths"]), "Unexpected inventory")
    for f, b in data.items():
        require(len(b) <= 25 * 1024**2, "Oversize " + f)
        if f in policy.get("reviewed", {}).get(version, {}):
            require(
                digest(b) == policy["reviewed"][version][f], "Unreviewed change " + f
            )
        elif f not in [
            "site/builder.js",
            "site/export-template.json",
            "START-HERE.md",
            "site/guide.html",
            "update.mjs",
            "Setup-Windows.cmd",
            "Update-Windows.cmd",
        ]:
            require(b == ref[f], "Unexpected drift " + f)
        if not f.endswith((".mp4", ".png")):
            require(
                not re.search(
                    rb"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|(?<![a-zA-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![a-zA-Z0-9])|(?<![a-zA-Z0-9])AIza[\w-]{35}(?![\w-])",
                    b,
                ),
                "Credential pattern " + f,
            )
    template = data["site/export-template.json"]
    require(
        digest(template).encode() in data["site/builder.js"],
        "Export template integrity",
    )
    content = json.loads(template)
    require(
        all(
            k in content
            for k in [
                "dist/app.js",
                "dist/app.css",
                "worker.mjs",
                "source/package.json",
                "setup.mjs",
            ]
        ),
        "Incomplete export",
    )
    require(
        json.loads(content["source/package.json"])["version"] == version,
        "Stale export template",
    )
    require(
        not any(k.startswith("private/") or k.endswith("/config.js") for k in content),
        "Private template data",
    )
    require(b"export-template.json" not in data["sw-template.js"], "Eager export cache")
    for f, h in policy["media"].items():
        require(digest(data["site/" + f]) == h, "Video hash " + f)
    require(data["site/guide.html"].count(version.encode()) >= 4, "Guide version slots")
    for f in [
        "update.mjs",
        "START-HERE.md",
        "Setup-Windows.cmd",
        "Update-Windows.cmd",
        "site/guide.html",
    ]:
        require(
            not re.search(rb"@(VERSION|PREVIOUS|OLDEST|NOTES)@", data[f]),
            "Unexpanded token " + f,
        )
    require(
        (b"AttendForge-" + version.encode() + b"-Cloud.zip") in data["site/guide.html"],
        "Guide link",
    )
    require(b"X-AF-Portal" in data["worker.mjs"], "Portal service")
    for f, template in [("site/guide.html", "guide"), ("START-HERE.md", "operator")]:
        require(data[f].decode() == render(template), "Wrong document " + f)
    for f in ["Update-Windows.cmd", "Setup-Windows.cmd", "update.mjs"]:
        require(
            ("AttendForge " + version).encode() in data[f]
            and b"@VERSION@" not in data[f],
            "Wrong version " + f,
        )
    require(
        (policy["oldest"] + " through " + prev).encode() in data["update.mjs"],
        "Updater range",
    )
    for n in ["Setup", "Update"]:
        require(
            ("node " + n.lower() + ".mjs\r\n").encode() in data[n + "-Windows.cmd"],
            "Launcher " + n,
        )
    require(b"<title>AttendForge</title>" in data["site/index.html"], "Tab title")
    require(
        version.encode() in data["site/builder.js"]
        and b"X-AF-Portal" in data["site/builder.js"],
        "Builder version or QR link",
    )
    require(
        b"media-src 'self' blob:" in data["site/_headers"]
        and b".mp4" not in data["sw-template.js"],
        "Media policy",
    )


def readzip(path, reference=False):
    with zipfile.ZipFile(path) as z:
        require(
            sorted(z.namelist())
            == sorted(
                n
                for n in policy["paths"]
                if not (
                    reference and prev == "4.3.9" and n == "site/export-template.json"
                )
            ),
            "Unsafe, duplicate or missing ZIP entry",
        )
        for i in z.infolist():
            require(
                not stat.S_ISLNK(i.external_attr >> 16) and i.file_size <= 25 * 1024**2,
                "Invalid entry " + i.filename,
            )
        return {n: z.read(n) for n in z.namelist()}


def faults(data, ref):
    tests = [
        (
            "token",
            "site/builder.js",
            data["site/builder.js"] + b' "AKIA' + b"0" * 16 + b'"',
        ),
        ("missing template", "site/export-template.json", None),
        ("wrong template", "site/export-template.json", b"{}"),
        ("guide", "site/guide.html", ref["site/guide.html"]),
        ("range", "update.mjs", data["update.mjs"].replace(prev.encode(), b"0.0.0")),
        ("video", "site/web-cinema.mp4", None),
        ("private", "site/.env", b"test"),
        ("style", "site/app.css", b"changed"),
        (
            "QR link",
            "site/builder.js",
            data["site/builder.js"].replace(b"X-AF-Portal", b"broken"),
        ),
    ]
    for label, f, b in tests:
        bad = data.copy()
        if b is None:
            del bad[f]
        else:
            bad[f] = b
        try:
            validate(bad, ref)
        except ValueError:
            continue
        raise ValueError("Missed fault " + label)
    for fn in [lambda: complete({"unit"}, set()), lambda: identical(b"a", b"b")]:
        try:
            fn()
        except ValueError:
            continue
        raise ValueError("Negative control failed")


def complete(expected, observed):
    require(
        expected == observed,
        "Unexpected or missing checks " + str(sorted(expected ^ observed)),
    )


def identical(a, b):
    require(a == b, "Rebuild mismatch")


def suite(src, old, dry, shots):
    ui = {"PUBLIC10": "1", "UI9": "1"}
    hub = ["node", "hub/test.mjs"]
    jobs = {}

    def job(label, cmd, marker, extra=None, cwd=src):
        jobs[label] = (cmd, cwd, extra, marker)

    job(
        "hosted-export",
        [sys.executable, "-B", "automation/export_check.py", str(dry / "site")],
        "Hosted export recovery and offline reload passed",
    )
    job("unit", ["npm", "test"], "fail 0")
    job("worker", hub, "Local Worker passed")
    job("navigation", hub, "Navigation and onboarding passed", {**ui,"AF_NAV_TEST":"current","AF_CAPTURE":"1"})
    job("public", hub, "queued, auto-synced and revoked access", ui)
    job(
        "switch",
        hub,
        "One matching row after upgrade and reload",
        {**ui, "AF_OPERATOR": str(old), "AF_SWITCH": "1"},
    )
    for k, key, marker in [
        ("portal", "PASS_TEST", "revocation and rotation passed"),
        ("themes", "THEME_SWITCH", "passed in both modes"),
        ("registration", "ROADMAP", "portal isolation passed"),
    ]:
        job(k, hub, marker, {**ui, key: "1"})
    for v, path in fixtures.items():
        job(
            "upgrade-" + v,
            ["node", "tests/upgrade.mjs", str(path)],
            (
                "Previous Worker read"
                if v == prev
                else "QR email and portal state preserved"
            ),
            {
                "AF_CAPABILITIES": ",".join(policy["fixtures"][v]["capabilities"]),
                **({"CHECK_ROLLBACK": "1"} if v == prev else {}),
            },
        )
    for k, marker in [
        ("browser", "autosave and mobile width passed"),
        ("shared-offline", "denial and retry passed"),
        ("quick", "encrypted restore passed"),
        ("barcode-camera", "exact student IDs and count"),
    ]:
        job(
            k,
            ["node", "tests/" + k + ".mjs"],
            marker,
            {"AF_ZIP": str(src / "smoke.zip")},
        )

    def browser(mode, path, out):
        return [
            sys.executable,
            "-B",
            "automation/browser.py",
            mode,
            str(path / "site"),
            str(out),
        ]

    for v, path in [(prev, old), (version, src / "operator")]:
        out = shots / v
        out.mkdir(parents=True, exist_ok=True)
        job(
            "branding-" + v,
            hub,
            "Captured eight organizer views",
            {
                **ui,
                "AF_OPERATOR": str(path),
                "AF_CAPTURE": "1",
                "PASS_TEST": "1",
                "PROOF": str(out),
            },
        )
        job("landing-" + v, browser("compare", path, out), "compare passed")
    job("player", browser("player", src / "operator", shots), "player passed")
    job("offline", browser("offline", dry, shots), "offline passed")
    # Include completed preflight checks as well as the scheduled browser and backend jobs.
    required_jobs = {
        "hosted-export",
        "unit",
        "worker",
        "public",
        "navigation",
        "switch",
        "portal",
        "themes",
        "registration",
        "browser",
        "shared-offline",
        "quick",
        "barcode-camera",
        "player",
        "offline",
        *("upgrade-" + v for v in fixtures),
        *("branding-" + v for v in (prev, version)),
        *("landing-" + v for v in (prev, version)),
    }
    complete(required_jobs, set(jobs))
    expected = required_jobs | set(report["tests"])

    def execute(label):
        try:
            text = run(label, *jobs[label])
            if label == "unit":
                count = re.search(r"pass (\d+)", text)
                require(
                    count and int(count[1]) >= 110 and "skipped 0" in text,
                    "Incomplete unit suite",
                )
                report["unitTests"] = int(count[1])
            if label == "public":
                require(
                    "50 design panel width checks passed" in text,
                    "Design checks skipped",
                )
            if label == "switch":
                require(
                    "Worker switched with three pending changes" in text,
                    "Switch skipped",
                )
            if label == "player":
                report["browser"] = text.splitlines()[0]
            return "PASS"
        except Exception as e:
            print(str(e), flush=True)
            return "FAIL — " + str(e)

    with ThreadPoolExecutor(max_workers=2) as pool:
        for label, result in zip(jobs, pool.map(execute, jobs)):
            report["tests"][label] = result
            dump(work / "progress.json", report)
    complete(expected, {k for k, r in report["tests"].items() if r == "PASS"})


def compare(shots, out):
    import base64

    a, b = shots / prev, shots / version
    names = sorted(p.name for p in a.glob("*.png"))
    require(
        len(names) == 34 and set(names) == {p.name for p in b.glob("*.png")},
        "Missing visual evidence",
    )
    html = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>AttendForge release comparison</title><style>body{font:16px system-ui;background:#092324;color:white;margin:3vw}
    select{font:inherit;padding:10px;border-radius:8px;background:#b5eee1}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2vw}img{max-width:100%;display:block;margin:auto}h2{font-size:18px}@media(max-width:640px){main{display:block}}</style>
    <h1>AttendForge release comparison</h1><p>Independent Chromium captures with reduced motion enabled. Light and dark refer to the tracker mode on QR sign-in views.</p>
    <select aria-label="View" onchange="show(this.value)">"""
    pairs = []
    drift = []
    for i, n in enumerate(names):
        if n[0].isdigit():
            w, j = map(int, n[:-4].split("-"))
            idx = (
                j % 3
                if w in (390, 1280)
                else [
                    390,
                    1280,
                    320,
                    768,
                    844,
                    359,
                    361,
                    379,
                    381,
                    599,
                    601,
                    759,
                    761,
                    989,
                    991,
                    1920,
                ].index(w)
                % 3
            )
            label = f"{w}px · {['Summit','Cobalt','Plum'][idx]} · {'Dark' if j>=3 else 'Light'}"
        else:
            label = n[:-4].replace("bar", " · Header").replace("gate", " · QR sign-in")
        html += f'<option value="{i}">{label}</option>'
        if sha(a / n) != sha(b / n):
            drift.append(n)
        pairs.append(
            [
                "data:image/png;base64,"
                + base64.b64encode((d / n).read_bytes()).decode()
                for d in (a, b)
            ]
        )
    html += (
        "</select><main>"
        + "".join(
            f'<section><h2>{v}</h2><img alt="{v}"></section>' for v in [prev, version]
        )
        + "</main>"
    )
    html += (
        "<script>const pairs="
        + json.dumps(pairs)
        + ';function show(i){document.querySelectorAll("img").forEach((im,n)=>im.src=pairs[i][n])}show(0)</script>'
    )
    out.write_text(html)
    require(not drift, "Visual changes " + str(drift))
    report["matchingScreenshots"] = len(names)


def verify():
    import csv
    from playwright.sync_api import sync_playwright

    tmp = Path(tempfile.mkdtemp(dir=work))
    src = tmp / "clean"
    out = tmp / "result"
    old = tmp / "previous"
    dry = tmp / "dry"
    shots = tmp / "shots"
    shutil.copytree(stage, out)
    data = readzip(out / archive)
    ref = readzip(fixtures[prev], reference=True)
    report.update(
        cloudSHA256=sha(out / archive),
        sourceSHA256=sha(out / source),
        bytes=(out / archive).stat().st_size,
        identicalFiles=sum(data[k] == ref.get(k) for k in data),
    )
    validate(data, ref)

    def size(blobs):
        return sum(
            len(gzip.compress(blobs["site/" + n], 6))
            for n in ["builder.js", "auth.js", "install.js"]
        )

    report["startup"] = {
        "previousBytes": size(ref),
        "candidateBytes": size(data),
        "reduction": round(100 * (1 - size(data) / size(ref)), 2),
        "deferredTemplate": len(gzip.compress(data["site/export-template.json"], 6)),
    }
    if version == "4.4.0":
        require(size(data) <= size(ref) * 0.5, "Startup JavaScript budget exceeded")
    if version == "4.4.1":
        require(size(data) <= size(ref) * 1.02, "Startup JavaScript budget exceeded")
    faults(data, ref)
    report["tests"]["inventory, versions, eleven negative controls"] = "PASS"

    def snapshot(folder):
        return {
            p.relative_to(folder).as_posix(): p.read_bytes()
            for p in folder.rglob("*")
            if p.is_file()
        }

    require(snapshot(out / "cloud-release") == data, "Release directory mismatch")
    with zipfile.ZipFile(out / source) as z:
        require(
            sorted(z.namelist()) == sorted(set(files) | set(docs.values())),
            "Unexpected source paths",
        )
        z.extractall(src)
    for f, p in inputs():
        if f not in ["package.json", "package-lock.json", *docs.values()]:
            identical((src / f).read_bytes(), p.read_bytes())
    require(
        archive in (src / "README.md").read_text()
        and archive in (src / install).read_text(),
        "Incorrect download target",
    )
    for f in ["package.json", "package-lock.json"]:
        want = json.loads((root / f).read_text())
        want["version"] = version
        if f.startswith("package-lock"):
            want["packages"][""]["version"] = version
        require(
            want == json.loads((src / f).read_text()), "Dependency or metadata drift"
        )
    for k, f in docs.items():
        require((src / f).read_text() == render(k), "Wrong " + f)
    for f in [guide, install]:
        identical((out / f).read_bytes(), (src / f).read_bytes())
    build(src, "rebuild")
    identical(
        (src / "AttendForge.html").read_bytes(), (out / "AttendForge.html").read_bytes()
    )
    identical(
        (src / "operator/site/self-host.zip").read_bytes(), (out / archive).read_bytes()
    )
    report["tests"]["clean source rebuild and standalone parity"] = "PASS"
    (src / "operator").rename(tmp / "rebuilt")
    with zipfile.ZipFile(out / archive) as z:
        z.extractall(src / "operator")
        z.extractall(dry)
    with zipfile.ZipFile(fixtures[prev]) as z:
        z.extractall(old)
    run(
        "dry",
        ["node", "update.mjs", "--dry-run", "--from=" + str(auto / "fixture")],
        dry,
        {"HOME": str(tmp), "WRANGLER_SEND_METRICS": "false"},
        "Local dry run only",
    )
    identical((dry / "site/self-host.zip").read_bytes(), (out / archive).read_bytes())
    report["tests"]["updater dry run and ZIP regeneration"] = "PASS"
    suite(src, old, dry, shots)
    identical((out / archive).read_bytes(), (stage / archive).read_bytes())
    identical((out / source).read_bytes(), (stage / source).read_bytes())
    compare(shots, out / (name + "Comparison.html"))
    perf = out / (name + "Performance.json")
    run(
        "mobile-performance",
        [
            sys.executable,
            "-B",
            "automation/performance.py",
            str(old / "site"),
            str(src / "operator/site"),
            str(perf),
        ],
        src,
        marker="Mobile measurements complete",
    )
    measured = json.loads(perf.read_text())
    require(len(measured["samples"]) == 200, "Incomplete performance sample")
    report["routes"] = measured["summary"]
    report["tests"]["mobile timing measurements"] = "PASS"
    if version == "4.4.0":
        require(report["routes"][0]["improvement"] >= 25, "Cold startup target missed")
        require(
            all(r["improvement"] >= -5 for r in report["routes"]),
            "Route timing regression needs review",
        )
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=config["CHROME"], args=["--no-sandbox"])
        page = b.new_page(offline=True)
        page.set_content((out / guide).read_text())
        page.emulate_media(media="print")
        page.evaluate("document.fonts.ready")
        require(page.locator("article").count() == 28, "Guide incomplete")
        page.pdf(path=str(out / (name + "Guide.pdf")), prefer_css_page_size=True)
        b.close()
    with (out / (name + "Manifest.csv")).open("w") as f:
        writer = csv.writer(f)
        writer.writerow(
            ["Path", "Bytes", prev + " SHA-256", version + " SHA-256", "Identical"]
        )
        for n in data:
            writer.writerow(
                [
                    n,
                    len(data[n]),
                    digest(ref[n]) if n in ref else "new",
                    digest(data[n]),
                    ref.get(n) == data[n],
                ]
            )
    report["changedFiles"] = [f for f in data if data[f] != ref.get(f)]
    report["status"] = "PASS for automated Linux checks"
    write_report(out)
    sums = lambda entries: "".join(
        sha(p) + "  " + p.name + "\n" for p in sorted(entries)
    )
    (out / "cloud-release.sha256").write_text(
        sums(out / f for f in [archive, guide, install])
    )
    (out / (name + "SHA256.txt")).write_text(
        sums(p for p in out.iterdir() if p.is_file())
    )
    if final.exists():
        identical((final / archive).read_bytes(), (out / archive).read_bytes())
        identical((final / source).read_bytes(), (out / source).read_bytes())
        out.rename(logs / "repeat")
    else:
        out.rename(final)
    dump(work / "progress.json", report)
    print("Verified", final, flush=True)


def write_report(folder):
    dump(folder / (name + "Verification.json"), report)
    lines = [
        "# AttendForge " + version + " verification",
        report["status"],
        "Reference package " + prev + " · " + policy["fixtures"][prev]["sha256"],
        "Cloud ZIP SHA-256  " + report.get("cloudSHA256", "unavailable"),
        "Source SHA-256  " + report.get("sourceSHA256", "unavailable"),
        f"{report.get('bytes',0):,} bytes · {report.get('identicalFiles',0)} of {len(policy['paths'])} package files byte-identical",
        f"{report.get('unitTests',0)} unit tests passed · {report.get('matchingScreenshots',0)} matching screenshot pairs",
        " · ".join(
            [
                report["node"],
                report["npm"],
                report.get("browser", "Chromium pending"),
                report["timestamp"],
            ]
        ),
        "## Startup and offline exports",
        (
            f"Startup JavaScript changed from {report['startup']['previousBytes']:,} to {report['startup']['candidateBytes']:,} bytes ({-report['startup']['reduction']:+.2f}% change, gzip level 6). The optional deployment template is {report['startup']['deferredTemplate']:,} bytes compressed. The calculation covers builder, auth and install scripts. Deployment-specific configuration and service-worker traffic are separate."
            if "startup" in report
            else "Measurements pending"
        ),
        "Chromium at 390 × 844, 12 Mbps download and 65 ms simulated latency. Ten cold and ten repeat visits per route and build, alternating order. Times are medians to enabled controls with local provider fixtures, desktop CPU and service workers blocked for timing isolation. Direct tracker and invitation results measure the signed-out gate. Offline installation and exports were tested separately. Blocking time in the raw data sums the portion of each observed long task above 50 ms in that navigation. Live service timing may differ.",
        "| Route | Visit | Previous ms | Candidate ms | Improvement |\n|---|---|---:|---:|---:|\n"
        + "\n".join(
            f"| {r['route']} | {r['mode']} | {r['previous']['ms']} | {r['candidate']['ms']} | {r['improvement']}% |"
            for r in report.get("routes", [])
        ),
        "Before generating deployment ZIPs offline, open Advanced builder while online and wait for the readiness confirmation in Review & export. Browser storage must remain available. The standalone editor remains self-contained.",
        "## Changed Cloud files",
        ", ".join(report.get("changedFiles", [])) or "Comparison incomplete",
        "## Automated checks",
        "| Check | Result |\n|---|---|\n"
        + "\n".join(f"| {k} | {r} |" for k, r in report["tests"].items()),
        "## Navigation and onboarding",
        "The owner workflow covers the empty workspace, adding a member, opening a session, reaching the scanner, dismissal after reload, returning through Resume and switching to list view. The test checks layout overflow at 320, 390, 768 and 1280 pixels, Filipino navigation, keyboard search and focus return after Escape. Permissions are checked separately with an invited scanner. The matching screenshot count below covers unchanged areas only.",
        "## Coverage",
        "The comparison covers 26 landing views and eight tracker header and QR sign-in views. Motion and on-demand video playback run separately. The public workflow checks 50 Design Studio layouts. The switch test changes the Worker and site while a client has a pending member, session and scan, then checks for one matching report row after reload.",
        "Negative controls cover missing and mismatched templates, a synthetic credential, stale guide, previous version range, missing movie, private file, stylesheet drift, broken portal request, missing test and mismatched rebuild.",
        "## Incomplete platform coverage",
        report["limits"],
        "## Operator precautions",
        "Sync devices and export a backup first. Keep the configured previous folder, extract the new kit separately and confirm the original URL, roles, pass and attendance after update. Pause entries and retain unsent scans if recovery is needed. The rollback rehearsal uses disposable local data.",
    ]
    (folder / (name + "Verification.md")).write_text("\n\n".join(lines) + "\n")


report = dict(
    version=version,
    previous=prev,
    timestamp=datetime.now(timezone.utc).isoformat(),
    status="INCOMPLETE",
    node="Node " + subprocess.check_output(["node", "-v"], text=True).strip(),
    npm="npm " + subprocess.check_output(["npm", "-v"], text=True).strip(),
    tests={},
    limits="Native Windows launch, Safari, physical mobile cameras and live deployment were not exercised. Chromium used local provider fixtures and in-memory standalone HTML routes. No live accounts or customer records were used.",
)
require(action in ["plan", "prepare", "verify", "release"], "Unknown command")
print(
    current,
    "→",
    version,
    "from",
    prev,
    "·",
    len(list(inputs())),
    "inputs",
    list(docs.values()),
    archive,
)
if action == "plan":
    if (root / archive).exists() and current != version:
        raise ValueError("Existing archive requires comparison before reuse")
    print(
        "Output",
        final,
        "existing archive",
        (root / archive).exists(),
        "Git ignores ZIP files. Check the explicit publication list before committing.",
    )
else:
    logs.mkdir(parents=True, exist_ok=True)
    try:
        if action != "verify":
            prepare()
        if action != "prepare":
            verify()
    except Exception as e:
        report["status"] = "FAIL or incomplete — " + str(e)
        write_report(logs)
        raise
