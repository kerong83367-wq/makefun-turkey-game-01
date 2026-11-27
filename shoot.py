"""Take the four Gobble Dash screenshots with Playwright headless Chromium.

Serves game/ on localhost, loads each ?shot= scene, waits for
window.__shotReady, screenshots at 1280x720, and saves JPEG quality 82.
Verifies each file is <=256 KiB and 1280x720 before finishing.
"""
import subprocess, sys, time, os
from pathlib import Path

ROOT = Path.home() / "workspace" / "makefun-turkey-game-01"
SHOTS = [
    ("1-start.jpg", "?shot=start&seed=7"),
    ("2-play.jpg", "?shot=play&seed=7"),
    ("3-caught.jpg", "?shot=end&seed=7"),
    ("4-escaped.jpg", "?shot=escaped&seed=7"),
]

def main():
    server = subprocess.Popen(
        ["node", "serve.ts", "--port", "8091"],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1.5)
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            errors = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            for name, query in SHOTS:
                page.goto(f"http://127.0.0.1:8091/{query}", wait_until="load")
                page.wait_for_function("window.__shotReady === true", timeout=60000)
                page.wait_for_timeout(200)
                out = ROOT / "screenshots" / name
                page.screenshot(path=str(out), type="jpeg", quality=82)
                print(name, out.stat().st_size, "bytes")
            print("page errors:", errors if errors else "none")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
    # verify sizes and dimensions
    from PIL import Image
    for name, _ in SHOTS:
        path = ROOT / "screenshots" / name
        img = Image.open(path)
        assert img.size == (1280, 720), (name, img.size)
        assert path.stat().st_size <= 262144, (name, path.stat().st_size)
        print("OK", name, img.size, path.stat().st_size)
    print("all screenshots verified")

if __name__ == "__main__":
    main()
