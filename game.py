"""Core Cookie Clicker game logic, independent of any UI."""

import json
import math
import time
from dataclasses import dataclass

COST_GROWTH = 1.15
SELL_REFUND = 0.5


@dataclass(frozen=True)
class Building:
    key: str
    name: str
    base_cost: float
    cps: float
    description: str


@dataclass(frozen=True)
class Upgrade:
    key: str
    name: str
    cost: float
    description: str
    # Either multiplies click power, or multiplies one building's output.
    target: str  # "click" or a building key
    multiplier: float
    # Unlocked once the player owns this many of the target (or total clicks for "click").
    requires: int


BUILDINGS = [
    Building("cursor", "Cursor", 15, 0.1, "Autoclicks once every 10 seconds."),
    Building("grandma", "Grandma", 100, 1, "A nice grandma to bake more cookies."),
    Building("farm", "Farm", 1_100, 8, "Grows cookie plants from cookie seeds."),
    Building("mine", "Mine", 12_000, 47, "Mines out cookie dough and chocolate chips."),
    Building("factory", "Factory", 130_000, 260, "Produces large quantities of cookies."),
    Building("bank", "Bank", 1_400_000, 1_400, "Generates cookies from interest."),
    Building("temple", "Temple", 20_000_000, 7_800, "Full of precious, ancient chocolate."),
    Building("wizard", "Wizard Tower", 330_000_000, 44_000, "Summons cookies with magic spells."),
]
BUILDINGS_BY_KEY = {b.key: b for b in BUILDINGS}

UPGRADES = [
    Upgrade("click1", "Reinforced Finger", 100, "Clicking is twice as effective.", "click", 2, 25),
    Upgrade("click2", "Carpal Tunnel Cream", 500, "Clicking is twice as effective.", "click", 2, 250),
    Upgrade("click3", "Ambidextrous", 10_000, "Clicking is twice as effective.", "click", 2, 1_000),
    Upgrade("cursor1", "Plastic Mouse", 500, "Cursors are twice as efficient.", "cursor", 2, 1),
    Upgrade("cursor2", "Iron Mouse", 5_000, "Cursors are twice as efficient.", "cursor", 2, 10),
    Upgrade("grandma1", "Forwards from Grandma", 1_000, "Grandmas are twice as efficient.", "grandma", 2, 1),
    Upgrade("grandma2", "Steel-plated Rolling Pins", 5_000, "Grandmas are twice as efficient.", "grandma", 2, 5),
    Upgrade("farm1", "Cheap Hoes", 11_000, "Farms are twice as efficient.", "farm", 2, 1),
    Upgrade("farm2", "Fertilizer", 55_000, "Farms are twice as efficient.", "farm", 2, 5),
    Upgrade("mine1", "Sugar Gas", 120_000, "Mines are twice as efficient.", "mine", 2, 1),
    Upgrade("factory1", "Sturdier Conveyor Belts", 1_300_000, "Factories are twice as efficient.", "factory", 2, 1),
    Upgrade("bank1", "Taller Tellers", 14_000_000, "Banks are twice as efficient.", "bank", 2, 1),
    Upgrade("temple1", "Golden Idols", 200_000_000, "Temples are twice as efficient.", "temple", 2, 1),
    Upgrade("wizard1", "Pointier Hats", 3_300_000_000, "Wizard towers are twice as efficient.", "wizard", 2, 1),
]
UPGRADES_BY_KEY = {u.key: u for u in UPGRADES}

_SUFFIXES = ["", " million", " billion", " trillion", " quadrillion", " quintillion",
             " sextillion", " septillion", " octillion", " nonillion", " decillion"]


def format_number(n: float) -> str:
    """Format a cookie count the way Cookie Clicker does (1,234 / 1.234 million)."""
    if n < 1_000_000:
        if n < 10 and n != int(n):
            return f"{n:.1f}"
        return f"{int(n):,}"
    tier = min(int(math.log10(n) // 3) - 1, len(_SUFFIXES) - 1)
    return f"{n / 1000 ** (tier + 1):.3f}{_SUFFIXES[tier]}"


class GameState:
    def __init__(self):
        self.cookies = 0.0
        self.total_baked = 0.0
        self.clicks = 0
        self.owned = {b.key: 0 for b in BUILDINGS}
        self.upgrades = set()
        # Temporary multiplier from golden cookies: (multiplier, expires_at)
        self.frenzy = (1.0, 0.0)

    # --- derived values -------------------------------------------------

    def frenzy_multiplier(self, now=None) -> float:
        mult, until = self.frenzy
        return mult if (now or time.time()) < until else 1.0

    def building_multiplier(self, key: str) -> float:
        mult = 1.0
        for ukey in self.upgrades:
            u = UPGRADES_BY_KEY[ukey]
            if u.target == key:
                mult *= u.multiplier
        return mult

    def building_cps(self, key: str) -> float:
        b = BUILDINGS_BY_KEY[key]
        return self.owned[key] * b.cps * self.building_multiplier(key)

    def base_cps(self) -> float:
        return sum(self.building_cps(b.key) for b in BUILDINGS)

    def cps(self, now=None) -> float:
        return self.base_cps() * self.frenzy_multiplier(now)

    def click_power(self, now=None) -> float:
        # Each click also earns 1% of base CPS so clicking stays relevant late game.
        power = (1 + 0.01 * self.base_cps()) * self.building_multiplier("click")
        return power * self.frenzy_multiplier(now)

    def building_cost(self, key: str, owned=None) -> float:
        if owned is None:
            owned = self.owned[key]
        return math.ceil(BUILDINGS_BY_KEY[key].base_cost * COST_GROWTH ** owned)

    def sell_value(self, key: str) -> float:
        if self.owned[key] == 0:
            return 0
        return math.floor(self.building_cost(key, self.owned[key] - 1) * SELL_REFUND)

    def upgrade_unlocked(self, key: str) -> bool:
        u = UPGRADES_BY_KEY[key]
        progress = self.clicks if u.target == "click" else self.owned[u.target]
        return progress >= u.requires

    def available_upgrades(self):
        return [u for u in UPGRADES if u.key not in self.upgrades and self.upgrade_unlocked(u.key)]

    # --- actions --------------------------------------------------------

    def _earn(self, amount: float):
        self.cookies += amount
        self.total_baked += amount

    def click(self, now=None) -> float:
        gained = self.click_power(now)
        self.clicks += 1
        self._earn(gained)
        return gained

    def tick(self, dt: float, now=None):
        self._earn(self.cps(now) * dt)

    def buy_building(self, key: str) -> bool:
        cost = self.building_cost(key)
        if self.cookies < cost:
            return False
        self.cookies -= cost
        self.owned[key] += 1
        return True

    def sell_building(self, key: str) -> bool:
        if self.owned[key] == 0:
            return False
        self.cookies += self.sell_value(key)
        self.owned[key] -= 1
        return True

    def buy_upgrade(self, key: str) -> bool:
        u = UPGRADES_BY_KEY[key]
        if key in self.upgrades or not self.upgrade_unlocked(key) or self.cookies < u.cost:
            return False
        self.cookies -= u.cost
        self.upgrades.add(key)
        return True

    def golden_cookie(self, kind: str, now=None) -> str:
        """Apply a golden cookie effect and return a message describing it."""
        now = now or time.time()
        if kind == "frenzy":
            self.frenzy = (7.0, now + 30)
            return "Frenzy! x7 cookie production for 30 seconds!"
        # "lucky": the smaller of 15% of the bank or 15 minutes of production, at least 13.
        gained = max(13, min(self.cookies * 0.15, self.base_cps() * 900))
        self._earn(gained)
        return f"Lucky! +{format_number(gained)} cookies!"

    # --- persistence ----------------------------------------------------

    def to_dict(self) -> dict:
        return {
            "cookies": self.cookies,
            "total_baked": self.total_baked,
            "clicks": self.clicks,
            "owned": self.owned,
            "upgrades": sorted(self.upgrades),
            "saved_at": time.time(),
        }

    @classmethod
    def from_dict(cls, data: dict, offline_progress=True) -> "GameState":
        g = cls()
        g.cookies = float(data.get("cookies", 0))
        g.total_baked = float(data.get("total_baked", g.cookies))
        g.clicks = int(data.get("clicks", 0))
        for key, count in data.get("owned", {}).items():
            if key in g.owned:
                g.owned[key] = int(count)
        g.upgrades = {k for k in data.get("upgrades", []) if k in UPGRADES_BY_KEY}
        if offline_progress and "saved_at" in data:
            # Earn half of normal production while away, capped at 24 hours.
            away = min(max(0.0, time.time() - data["saved_at"]), 86_400)
            g._earn(g.base_cps() * away * 0.5)
        return g

    def save(self, path):
        with open(path, "w") as f:
            json.dump(self.to_dict(), f, indent=2)

    @classmethod
    def load(cls, path) -> "GameState":
        try:
            with open(path) as f:
                return cls.from_dict(json.load(f))
        except (OSError, ValueError):
            return cls()
