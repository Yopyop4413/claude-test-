# Cookie Clicker

A Cookie Clicker clone written in Python with Tkinter (no third-party packages).

```
python cookie_clicker.py
```

- **Click the big cookie** (or press Space) to bake cookies.
- **Buildings** produce cookies per second. Left-click to buy, right-click to sell for a 50% refund. Each one costs 15% more than the last.
- **Upgrades** unlock as you progress and double click power or a building's output.
- **Golden cookies** appear every 1–3 minutes. Click one for a 30-second x7 Frenzy or a Lucky cookie bonus.
- Progress autosaves every 30 seconds and when you close the window, to `~/.cookie_clicker_save.json`. While you're away you earn half your normal production, up to 24 hours.

`game.py` holds the game logic, separate from the UI in `cookie_clicker.py`.

On Linux you may need to install Tk first: `sudo apt install python3-tk`.
