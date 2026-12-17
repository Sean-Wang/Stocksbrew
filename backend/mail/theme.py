"""Colour and type tokens for stocksbrew email, baked to hex.

Studio (light) and Night (dark), the look of the app since Dec 2026: app/globals.css `:root` and `.dark`. A white
canvas, graphite ink and hairlines. Filled buttons are ink; copper is for links only. Email clients cannot read CSS
custom properties, so every value here is a literal. lib/emails/subscriber-confirm.ts carries its own copy.
"""
from __future__ import annotations

# surfaces
PAGE = "#ffffff"  # --oa-page, the canvas
CARD = "#ffffff"  # --oa-card: an outline on the canvas, not a raised plate
WELL = "#f4f6f5"  # --oa-bg, nested panels and the area under a chart line

# text
INK = "#171b20"  # --ink
BODY = "#343a40"
MUTED = "#5f676d"  # --oa-muted-fg

# lines
BORDER = "#e1e4e4"
DIVIDER = "#e6e8e8"  # --oa-border on white

# the one filled button, in ink
ACTION = "#1c2124"  # --oa-action
ACTION_FG = "#ffffff"

# links only
COPPER = "#a54a23"  # --oa-primary
COPPER_WASH = "#f9f1ec"

# data colours: every move, and the calls Buy more and Sell some
UP = "#067554"  # --signal-bullish
UP_WASH = "#e6f6ee"
DOWN = "#ba393f"  # --signal-bearish
DOWN_WASH = "#fff0ee"
CAUTION_WASH = "#f8f3e6"

# charts: the line, and a bar that is neither up nor down
LINE = "#8b949a"
LINE_UP = "#0a966d"  # --oa-line-up
LINE_DOWN = "#d4494e"  # --oa-line-down
BAR_FLAT = "#c9cfd1"

# dark mode (Night), for clients that honour prefers-color-scheme (Apple Mail, iOS, Outlook for Mac).
# Gmail ignores it and inverts on its own, so the light values above stay the inline default.
D_PAGE = "#121619"
D_CARD = "#171c20"
D_WELL = "#20272c"
D_INK = "#eff2f5"
D_BODY = "#d3d9de"
D_MUTED = "#a1aab3"
D_BORDER = "#2f373e"
D_ACTION = "#e6eff4"
D_ACTION_FG = "#162125"
D_COPPER = "#f7b277"
D_UP = "#64dbaf"
D_DOWN = "#ff9196"
D_UP_WASH = "#13392f"
D_DOWN_WASH = "#391e25"
D_LINE = "#6d7881"
D_LINE_UP = "#49d3a7"
D_LINE_DOWN = "#ff7f86"

# Geist is the app's face. Apple Mail loads it from FONT_FILE (public/email/geist.woff2); everywhere else the stack
# falls through to the system face.
FONT_FILE = "/email/geist.woff2"
FONT = "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Arial,sans-serif"

# sizes: nothing under 13px
TEXT_XS = 13
TEXT_SM = 14
TEXT_MD = 16

RADIUS = 16
RADIUS_SM = 10
WIDTH = 600
