"""Optional real-browser smoke test, with synthetic data only.

Install Python Playwright + target browser on a development machine:
  python -m pip install playwright
  python -m playwright install chromium
  python scripts/browser-check.py chromium
Supports firefox or webkit when their Playwright binaries are installed.
Set BLYNX_QA_SCREENSHOTS to a scratch directory to save synthetic screenshots.
Set BLYNX_QA_BROWSER_EXECUTABLE to use an installed compatible browser binary.
No browser runtime dependency is added to Blynx.
"""
from pathlib import Path
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
screenshot_dir = Path(os.environ["BLYNX_QA_SCREENSHOTS"]) if os.environ.get("BLYNX_QA_SCREENSHOTS") else None
if screenshot_dir:
    screenshot_dir.mkdir(parents=True, exist_ok=True)
browser_name = sys.argv[1] if len(sys.argv) > 1 else "chromium"
if browser_name not in ("chromium", "firefox", "webkit"):
    raise SystemExit("Choose chromium, firefox or webkit.")
with tempfile.TemporaryDirectory(prefix="blynx-ui-qa-") as folder:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    env = {**os.environ, "NODE_ENV": "development", "DATABASE_PATH": str(Path(folder) / "test.sqlite"),
           "PORT": str(port), "APP_ORIGIN": origin}
    seed = subprocess.check_output(["node", "scripts/demo.mjs"], cwd=root, env=env, text=True)
    password = re.search(r"Generated demo password: (\S+)", seed).group(1)
    server = subprocess.Popen(["node", "server.mjs"], cwd=root, env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(origin + "/healthz", timeout=1).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Application did not start.")
        with sync_playwright() as pw:
            browser = getattr(pw, browser_name).launch(**({"executable_path": os.environ["BLYNX_QA_BROWSER_EXECUTABLE"]} if os.environ.get("BLYNX_QA_BROWSER_EXECUTABLE") else {}))
            for width in (360, 768, 1440):
                context = browser.new_context(viewport={"width": width, "height": 900})
                page = context.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))

                def fit():
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"Horizontal overflow at {width}px"

                def screenshot(label):
                    if screenshot_dir:
                        page.screenshot(path=str(screenshot_dir / f"{browser_name}-{width}-{label}.png"), full_page=True)

                def login(email):
                    page.goto(origin)
                    page.get_by_text("Need help signing in?", exact=True).click()
                    expect(page.get_by_text("Use the code provided by your administrator", exact=False)).to_be_visible()
                    fit()
                    page.get_by_text("Need help signing in?", exact=True).click()
                    page.get_by_label("Institute code").fill("campus-demo")
                    page.get_by_label("Email address").fill(email)
                    page.get_by_label("Password", exact=True).fill(password)
                    page.get_by_role("button", name="Sign in", exact=True).click()
                    expect(page.get_by_role("heading", name="Overview", exact=True)).to_be_visible()
                    page.evaluate("document.fonts.ready")
                    assert page.evaluate("document.fonts.check('700 24px Barlow Condensed')")
                    assert page.evaluate("document.fonts.check('400 16px IBM Plex Sans')")
                    expect(page.locator(".workbench")).to_be_visible()
                    fit()

                login("builder@example.test")
                screenshot("overview")
                page.get_by_role("button", name="Start tutorial", exact=True).click()
                expect(page.get_by_role("heading", name="Student builder guide")).to_be_visible()
                expect(page.get_by_role("heading", name="Set up your developer profile")).to_be_visible()
                expect(page.get_by_role("button", name="Previous step")).to_be_disabled()
                fit()
                screenshot("student-guide")
                page.get_by_role("button", name="Next step").click()
                expect(page.get_by_role("heading", name="Find a problem and apply")).to_be_visible()
                page.get_by_role("button", name="Find open problems").click()
                expect(page.get_by_label("Filter by status")).to_have_value("open")
                page.get_by_role("button", name="Help & tutorial").click()
                expect(page.get_by_role("heading", name="Find a problem and apply")).to_be_visible()
                page.get_by_text("Who can choose builders or review a solution?", exact=True).click()
                expect(page.get_by_text("The problem requester, faculty and administrators", exact=False)).to_be_visible()
                fit()
                page.get_by_role("button", name="Overview", exact=True).click()
                expect(page.get_by_role("heading", name="Overview", exact=True)).to_be_visible()
                page.get_by_role("button", name=re.compile(r"^Open problems:")).click()
                expect(page.get_by_label("Filter by status")).to_have_value("open")
                fit()
                page.get_by_role("button", name="My projects").click()
                expect(page.get_by_role("heading", name="My projects")).to_be_visible()
                page.get_by_role("button", name="Open project").click()
                expect(page.get_by_role("heading", name="Milestone plan")).to_be_visible()
                expect(page.get_by_text("Blocked", exact=True)).to_be_visible()
                fit()
                screenshot("milestone-plan")
                card = page.locator(".milestone-card").filter(has_text="Build searchable directory")
                card.get_by_text("Edit milestone", exact=True).click()
                card.get_by_label("Status", exact=True).select_option("todo")
                card.get_by_role("button", name="Save milestone").click()
                expect(page.get_by_text("To do", exact=True)).to_be_visible()
                card = page.locator(".milestone-card").filter(has_text="Build searchable directory")
                card.get_by_role("button", name="Complete", exact=True).click()
                expect(page.get_by_role("button", name="Submit for review")).to_be_visible()
                page.get_by_label("Tool title", exact=True).fill(f"Directory iteration {width}")
                page.get_by_label("Description", exact=True).fill("A synthetic submission with accessible search and documented setup.")
                page.get_by_label("HTTPS tool URL").fill("https://example.test/demo")
                page.get_by_role("button", name="Submit for review").click()
                expect(page.get_by_role("heading", name="Submission history")).to_be_visible()
                page.get_by_role("button", name="Sign out").click()

                login("faculty@example.test")
                page.get_by_role("button", name="Help & tutorial").click()
                expect(page.get_by_role("heading", name="Faculty reviewer guide")).to_be_visible()
                menu = page.locator(".guide-steps-menu > summary")
                if not page.get_by_role("button", name="Review a submitted tool", exact=False).is_visible():
                    menu.click()
                page.get_by_role("button", name="Review a submitted tool", exact=False).click()
                fit()
                screenshot("faculty-guide")
                page.get_by_role("button", name="Open Faculty & reports").click()
                expect(page.get_by_role("heading", name="Faculty & reports")).to_be_visible()
                page.get_by_role("button", name="Overview", exact=True).click()
                faculty_nav = page.get_by_role("button", name="Faculty & reports")
                if not faculty_nav.is_visible():
                    page.locator(".secondary-nav > summary").click()
                faculty_nav.click()
                page.get_by_role("button", name="View problem").click()
                expect(page.get_by_role("heading", name="Assess submission")).to_be_visible()
                screenshot("faculty-review")
                for name in ("Functionality", "Security & privacy", "Usability & accessibility", "Maintainability", "Documentation"):
                    page.get_by_label(name, exact=True).select_option("meets")
                page.get_by_label("Usability & accessibility", exact=True).select_option("revise")
                page.get_by_label("Review decision").select_option("changes_requested")
                page.get_by_label("Evidence and feedback").fill("Improve keyboard navigation and test the revised flow.")
                fit()
                page.get_by_role("button", name="Save review").click()
                expect(page.get_by_role("heading", name="Revision requested")).to_be_visible()
                fit()
                page.get_by_role("button", name="Sign out").click()

                login("builder@example.test")
                page.get_by_role("button", name="My projects").click()
                page.get_by_role("button", name="Open project").click()
                expect(page.get_by_role("heading", name="Revision requested")).to_be_visible()
                expect(page.get_by_role("heading", name="Resubmit your solution")).to_be_visible()
                # Next viewport reuses synthetic DB: restore the incomplete blocked milestone.
                card = page.locator(".milestone-card").filter(has_text="Build searchable directory")
                card.get_by_text("Edit milestone", exact=True).click()
                card.get_by_label("Status", exact=True).select_option("blocked")
                card.get_by_label("Blocker (required when blocked)").fill("Waiting for synthetic room data.")
                card.get_by_role("button", name="Save milestone").click()
                expect(page.get_by_text("Blocked", exact=True)).to_be_visible()
                page.get_by_role("button", name="Sign out").click()
                login("admin@example.test")
                page.get_by_role("button", name="Help & tutorial").click()
                expect(page.get_by_role("heading", name="Institute administrator guide")).to_be_visible()
                expect(page.get_by_role("heading", name="Invite faculty and students")).to_be_visible()
                fit()
                screenshot("admin-guide")
                page.get_by_role("button", name="Open Administration").click()
                expect(page.get_by_role("heading", name="Administration")).to_be_visible()
                fit()
                assert not errors, errors
                context.close()
                print(f"PASS {browser_name} {width}px: login help, all role tutorials, navigation, milestone, review, revision, overflow")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
