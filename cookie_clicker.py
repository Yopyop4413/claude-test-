"""Cookie Clicker clone with a Tkinter UI.

Run with:  python cookie_clicker.py
Click the big cookie, buy buildings (right-click a building to sell one),
buy upgrades, and catch golden cookies when they appear.
"""

import math
import os
import random
import time
import tkinter as tk

from game import BUILDINGS, GameState, format_number

SAVE_PATH = os.path.join(os.path.expanduser("~"), ".cookie_clicker_save.json")
TICK_MS = 50
AUTOSAVE_MS = 30_000

BG = "#2b1d14"
PANEL = "#3b2a1e"
TEXT = "#f5e6d3"
MUTED = "#a8927c"
GOOD = "#7ddc6f"
BAD = "#d87a6a"
COOKIE = "#c98a4b"
COOKIE_EDGE = "#8a5a2b"
CHIP = "#4a2c17"
GOLD = "#f2c94c"

COOKIE_R = 110


class CookieClickerApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.game = GameState.load(SAVE_PATH)
        self.last_tick = time.time()
        self.golden = None  # (canvas item ids, expires_at)
        self.next_golden = time.time() + random.uniform(60, 180)
        self.shown_upgrades = None

        root.title("Cookie Clicker")
        root.configure(bg=BG)
        root.geometry("900x600")
        root.minsize(760, 520)

        self._build_left()
        self._build_right()

        root.protocol("WM_DELETE_WINDOW", self.on_close)
        root.bind("<space>", lambda e: self.on_cookie_click(None))
        self.root.after(TICK_MS, self.loop)
        self.root.after(AUTOSAVE_MS, self.autosave)

    # --- layout ---------------------------------------------------------

    def _build_left(self):
        left = tk.Frame(self.root, bg=BG)
        left.pack(side="left", fill="both", expand=True)

        self.count_label = tk.Label(left, bg=BG, fg=TEXT, font=("Helvetica", 26, "bold"))
        self.count_label.pack(pady=(24, 0))
        self.cps_label = tk.Label(left, bg=BG, fg=MUTED, font=("Helvetica", 13))
        self.cps_label.pack()

        self.canvas = tk.Canvas(left, bg=BG, highlightthickness=0, width=420, height=380)
        self.canvas.pack(fill="both", expand=True)
        self.canvas.bind("<Configure>", lambda e: self.draw_cookie())
        self.cookie_scale = 1.0

        self.status_label = tk.Label(left, bg=BG, fg=GOLD, font=("Helvetica", 12, "bold"))
        self.status_label.pack(pady=(0, 4))
        self.stats_label = tk.Label(left, bg=BG, fg=MUTED, font=("Helvetica", 10))
        self.stats_label.pack(pady=(0, 12))

    def _build_right(self):
        right = tk.Frame(self.root, bg=PANEL, width=340)
        right.pack(side="right", fill="y")
        right.pack_propagate(False)

        tk.Label(right, text="Upgrades", bg=PANEL, fg=TEXT,
                 font=("Helvetica", 14, "bold")).pack(anchor="w", padx=10, pady=(10, 2))
        self.upgrade_frame = tk.Frame(right, bg=PANEL)
        self.upgrade_frame.pack(fill="x", padx=10)

        tk.Label(right, text="Buildings  (right-click to sell)", bg=PANEL, fg=TEXT,
                 font=("Helvetica", 14, "bold")).pack(anchor="w", padx=10, pady=(12, 2))

        self.building_rows = {}
        for b in BUILDINGS:
            row = tk.Frame(right, bg=PANEL)
            row.pack(fill="x", padx=10, pady=2)
            btn = tk.Button(row, anchor="w", justify="left", relief="flat", bd=0,
                            font=("Helvetica", 11), padx=8, pady=3,
                            command=lambda k=b.key: self.buy_building(k))
            btn.pack(side="left", fill="x", expand=True)
            btn.bind("<Button-3>", lambda e, k=b.key: self.sell_building(k))
            btn.bind("<Button-2>", lambda e, k=b.key: self.sell_building(k))  # macOS
            owned = tk.Label(row, bg=PANEL, fg=TEXT, width=4, font=("Helvetica", 16, "bold"))
            owned.pack(side="right")
            self._tooltip(btn, b.description)
            self.building_rows[b.key] = (btn, owned)

    def _tooltip(self, widget, text):
        def show(_):
            self.status_label.config(text=text, fg=MUTED)
        widget.bind("<Enter>", show, add="+")
        widget.bind("<Leave>", lambda _: self.status_label.config(text=""), add="+")

    # --- drawing --------------------------------------------------------

    def cookie_center(self):
        return self.canvas.winfo_width() / 2, self.canvas.winfo_height() / 2

    def draw_cookie(self):
        self.canvas.delete("cookie")
        cx, cy = self.cookie_center()
        r = COOKIE_R * self.cookie_scale
        self.canvas.create_oval(cx - r, cy - r, cx + r, cy + r, fill=COOKIE,
                                outline=COOKIE_EDGE, width=6, tags=("cookie", "clickable"))
        rng = random.Random(42)  # same chip layout every redraw
        for _ in range(14):
            ang = rng.uniform(0, 2 * math.pi)
            dist = math.sqrt(rng.random()) * r * 0.78
            cr = rng.uniform(0.07, 0.12) * r
            x, y = cx + math.cos(ang) * dist, cy + math.sin(ang) * dist
            self.canvas.create_oval(x - cr, y - cr, x + cr, y + cr, fill=CHIP,
                                    outline="", tags=("cookie", "clickable"))
        self.canvas.tag_bind("clickable", "<Button-1>", self.on_cookie_click)
        self.canvas.tag_lower("cookie")

    def pop_text(self, x, y, text, color=TEXT):
        item = self.canvas.create_text(x, y, text=text, fill=color,
                                       font=("Helvetica", 16, "bold"))
        self._float(item, 20)

    def _float(self, item, steps):
        if steps <= 0:
            self.canvas.delete(item)
            return
        self.canvas.move(item, 0, -3)
        self.root.after(40, self._float, item, steps - 1)

    # --- actions --------------------------------------------------------

    def on_cookie_click(self, event):
        gained = self.game.click()
        if event is None:
            x, y = self.cookie_center()
        else:
            x, y = event.x, event.y
        self.pop_text(x + random.uniform(-15, 15), y - 10, f"+{format_number(gained)}")
        self.cookie_scale = 0.94
        self.draw_cookie()
        self.root.after(70, self._restore_cookie)
        self.refresh()

    def _restore_cookie(self):
        self.cookie_scale = 1.0
        self.draw_cookie()

    def buy_building(self, key):
        if self.game.buy_building(key):
            self.refresh()

    def sell_building(self, key):
        if self.game.sell_building(key):
            self.refresh()

    def buy_upgrade(self, key):
        if self.game.buy_upgrade(key):
            self.refresh()

    # --- golden cookies -------------------------------------------------

    def spawn_golden(self):
        w, h = self.canvas.winfo_width(), self.canvas.winfo_height()
        x, y = random.uniform(30, max(31, w - 30)), random.uniform(30, max(31, h - 30))
        r = 22
        item = self.canvas.create_oval(x - r, y - r, x + r, y + r, fill=GOLD,
                                       outline="#b8860b", width=3)
        self.canvas.tag_bind(item, "<Button-1>", lambda e: self.click_golden(x, y))
        self.golden = (item, time.time() + 13)

    def click_golden(self, x, y):
        self.remove_golden()
        kind = random.choice(["frenzy", "lucky"])
        msg = self.game.golden_cookie(kind)
        self.pop_text(x, y, msg.split("!")[0] + "!", GOLD)
        self.status_label.config(text=msg, fg=GOLD)
        self.refresh()

    def remove_golden(self):
        if self.golden:
            self.canvas.delete(self.golden[0])
            self.golden = None
        self.next_golden = time.time() + random.uniform(60, 180)

    # --- main loop ------------------------------------------------------

    def loop(self):
        now = time.time()
        self.game.tick(now - self.last_tick, now)
        self.last_tick = now

        if self.golden and now > self.golden[1]:
            self.remove_golden()
        elif not self.golden and now > self.next_golden:
            self.spawn_golden()

        self.refresh()
        self.root.after(TICK_MS, self.loop)

    def refresh(self):
        g = self.game
        self.count_label.config(text=f"{format_number(g.cookies)} cookies")
        cps_text = f"per second: {format_number(g.cps())}"
        if g.frenzy_multiplier() > 1:
            remaining = int(g.frenzy[1] - time.time())
            cps_text += f"   (Frenzy x{g.frenzy_multiplier():g}, {remaining}s)"
        self.cps_label.config(text=cps_text)
        self.stats_label.config(
            text=f"Baked all time: {format_number(g.total_baked)}   ·   "
                 f"Clicks: {g.clicks:,}   ·   Per click: {format_number(g.click_power())}")

        for b in BUILDINGS:
            btn, owned = self.building_rows[b.key]
            cost = g.building_cost(b.key)
            affordable = g.cookies >= cost
            btn.config(text=f"{b.name}\n{format_number(cost)} cookies  ·  "
                            f"{format_number(g.building_cps(b.key))}/s",
                       bg="#5a4030" if affordable else "#33251a",
                       fg=GOOD if affordable else BAD,
                       activebackground="#6b4c39")
            owned.config(text=str(g.owned[b.key]) if g.owned[b.key] else "")

        self._refresh_upgrades()

    def _refresh_upgrades(self):
        available = self.game.available_upgrades()
        keys = [u.key for u in available]
        if keys != self.shown_upgrades:
            self.shown_upgrades = keys
            for child in self.upgrade_frame.winfo_children():
                child.destroy()
            self.upgrade_buttons = []
            if not available:
                tk.Label(self.upgrade_frame, text="None available yet", bg=PANEL,
                         fg=MUTED, font=("Helvetica", 10)).pack(anchor="w")
            for u in available[:6]:
                btn = tk.Button(self.upgrade_frame, anchor="w", relief="flat", bd=0,
                                font=("Helvetica", 10), padx=6, pady=2,
                                command=lambda k=u.key: self.buy_upgrade(k))
                btn.pack(fill="x", pady=1)
                self._tooltip(btn, u.description)
                self.upgrade_buttons.append((btn, u))
        for btn, u in self.upgrade_buttons:
            affordable = self.game.cookies >= u.cost
            btn.config(text=f"{u.name}  —  {format_number(u.cost)}",
                       bg="#5a4030" if affordable else "#33251a",
                       fg=GOOD if affordable else BAD, activebackground="#6b4c39")

    # --- saving ---------------------------------------------------------

    def autosave(self):
        self.game.save(SAVE_PATH)
        self.root.after(AUTOSAVE_MS, self.autosave)

    def on_close(self):
        self.game.save(SAVE_PATH)
        self.root.destroy()


def main():
    root = tk.Tk()
    CookieClickerApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
