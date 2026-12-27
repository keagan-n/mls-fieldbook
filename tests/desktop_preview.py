"""End-to-end checks in fresh, isolated Chromium profiles using a production build.

Run after npm run build with Playwright installed. PW_CHANNEL=chrome uses an
installed Chrome. Desktop integration is tested separately in Electron.
"""

import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from browser.lessons import (
    all_cases,
    curriculum,
    retired,
    lesson_exit,
    lessons,
    library_transfer,
    bank_switch,
)
from browser.practice import drills, credentials, recovery, study, timed
from browser.selection import reading, topics
from browser.session import ROOT
from browser.updates import updates
from browser.status import reset_progress, waiting
from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def scenarios():
    checks = (
        study,
        recovery,
        reset_progress,
        waiting,
        reading,
        topics,
        lessons,
        lesson_exit,
        library_transfer,
        bank_switch,
        retired,
        drills,
        timed,
        credentials,
        all_cases,
        curriculum,
        updates,
    )
    selected = set(os.getenv("PW_TEST", "").split())
    unknown = selected.difference(check.__name__ for check in checks)
    if unknown:
        raise SystemExit("Unknown PW_TEST selection: " + ", ".join(sorted(unknown)))
    return [check for check in checks if not selected or check.__name__ in selected]


if __name__ == "__main__":
    checks = scenarios()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PW_CHANNEL") or None)
        try:
            with ThreadingHTTPServer(
                ("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "dist"))
            ) as server:
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    for check in checks:
                        check(browser, f"http://127.0.0.1:{server.server_port}/")
                finally:
                    server.shutdown()
        finally:
            browser.close()
