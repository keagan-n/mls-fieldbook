import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tests/output"
OUT.mkdir(exist_ok=True)
KEY = "mls-fieldbook.profile.v1"
LESSONS = json.loads((ROOT / "app/generated.json").read_text(encoding="utf-8"))[
    "lessons"
]


class Session:
    def __init__(self, browser, url, clock=False):
        self.errors = []
        self.mock_clock = clock
        self.page = page = browser.new_page(
            viewport={"width": 1320, "height": 900}, accept_downloads=True
        )
        page.set_default_timeout(9000)
        page.on(
            "pageerror",
            lambda e: self.errors.append(str(e)) or print(e.stack, flush=True),
        )
        page.on(
            "request",
            lambda r: (
                self.errors.append("Unexpected request " + r.url[:70])
                if not r.url.startswith((url, "data:", "blob:"))
                else None
            ),
        )
        if clock:
            page.clock.install()
        page.goto(url, wait_until="networkidle")
        self.button("Start practice").first.wait_for()

    def button(self, label, exact=True):
        return self.page.get_by_role("button", name=label, exact=exact)

    def click(self, label, exact=True):
        self.button(label, exact).first.click()

    def screen(self, name, full=False):
        self.page.evaluate("() => document.fonts.ready")
        if not self.mock_clock:
            self.page.evaluate(
                "() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))"
            )
        self.page.screenshot(
            path=OUT / f"{name}.png", full_page=full, animations="disabled"
        )

    def sizes(self, name):
        for w in [390, 760, 1024, 1320]:
            self.page.set_viewport_size({"width": w, "height": 850})
            assert self.page.evaluate(
                "document.documentElement.scrollWidth<=innerWidth"
            ), (w, name)
            if w in (760, 390):
                self.screen(f"{name}-{w}")

    def profile(self):
        return self.page.evaluate("key=>JSON.parse(localStorage.getItem(key))", KEY)

    def close(self):
        assert not self.errors, self.errors
        self.page.close()
