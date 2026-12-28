#!/usr/bin/env python3
"""Generate PocketRemote app and tray icon SVGs from the master symbol geometry.
Run from brand/: python3 build/make_icons.py
Colours: crisp pure white (#FAFAFA) P mark + Electric Indigo (#6366F1) pocket light on obsidian (#09090B)."""
import re, os

GROUND = "#09090b"
GROUND_TOP = "#14141c"
RIM = "#272736"
WHITE = "#fafafa"
INDIGO = "#6366f1"
INDIGO_HI = "#818cf8"
OUT = "kit/dist"
os.makedirs(OUT, exist_ok=True)


def geometry(path):
    s = open(path).read()
    g = re.search(r'<g transform="translate\(([-\d.]+) 0\)">\s*(.*?)\s*</g>', s, re.S)
    return float(g.group(1)), g.group(2)


tx_main, body_main = geometry("kit/symbol.svg")          # P with the light
tx_small, body_small = geometry("kit/symbol-small.svg")  # heavier cut with the light
tx_glyph, body_glyph = geometry("kit/symbol-glyph.svg")  # heavier cut, empty pocket


def fill_solid(body, colour):
    return body.replace('fill="#000"', f'fill="{colour}"')


def fill_duotone(body, p_colour, dot_colour):
    """Colour the P path in white and the pocket light circle in Electric Indigo."""
    out = re.sub(r'(<path[^>]*?)fill="#000"', rf'\1fill="{p_colour}"', body)
    out = re.sub(r'(<circle[^>]*?)fill="#000"', rf'\1fill="{dot_colour}"', out)
    return out


def svg(vb, inner, extra=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{extra}>\n{inner}\n</svg>\n'


def bg_defs(prefix):
    return (
        f'<defs>'
        f'<linearGradient id="{prefix}bg" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0%" stop-color="{GROUND_TOP}"/>'
        f'<stop offset="100%" stop-color="{GROUND}"/>'
        f'</linearGradient>'
        f'<radialGradient id="{prefix}dot" cx="35%" cy="30%" r="70%">'
        f'<stop offset="0%" stop-color="{INDIGO_HI}"/>'
        f'<stop offset="100%" stop-color="{INDIGO}"/>'
        f'</radialGradient>'
        f'</defs>'
    )


def place(body, tx, cx, cy, scale, p_colour=WHITE, dot_colour=None):
    coloured = fill_solid(body, p_colour) if dot_colour is None else fill_duotone(body, p_colour, dot_colour)
    return (
        f'<g transform="translate({cx} {cy}) scale({scale}) translate({-128 - tx} -128)">'
        f'<g transform="translate({tx} 0)">{coloured}</g></g>'
    )


def write(name, text):
    open(f"{OUT}/{name}", "w").write(text)


# ---- Android adaptive icon: 108 dp canvas, safe zone = 66 dp circle. Mark diagonal ~ 62 dp.
s = 62 / 216.0
write(
    "ic_launcher_background.svg",
    svg("0 0 108 108", bg_defs("ab") + '<rect width="108" height="108" fill="url(#abbg)"/>'),
)
write(
    "ic_launcher_foreground.svg",
    svg("0 0 108 108", bg_defs("af") + place(body_main, tx_main, 54, 54, s, WHITE, "url(#afdot)")),
)
write(
    "ic_launcher_monochrome.svg",
    svg("0 0 108 108", place(body_main, tx_main, 54, 54, s, "#000")),
)
write(
    "android-adaptive-preview.svg",
    svg(
        "0 0 108 108",
        bg_defs("ap")
        + '<clipPath id="m"><circle cx="54" cy="54" r="54"/></clipPath><g clip-path="url(#m)">'
        + '<rect width="108" height="108" fill="url(#apbg)"/>'
        + place(body_main, tx_main, 54, 54, s, WHITE, "url(#apdot)")
        + "</g>",
    ),
)
write(
    "play-store-512.svg",
    svg(
        "0 0 512 512",
        bg_defs("ps")
        + '<rect width="512" height="512" fill="url(#psbg)"/>'
        + place(body_main, tx_main, 256, 256, 0.56 * 512 / 176.0, WHITE, "url(#psdot)"),
    ),
)
write(
    "splash-icon.svg",
    svg(
        "0 0 512 512",
        bg_defs("sp")
        + place(body_main, tx_main, 256, 256, 0.56 * 512 / 176.0, WHITE, "url(#spdot)"),
    ),
)

# ---- macOS app icon: 1024 canvas, 824 tile with 185 corner radius (Big Sur grid), subtle obsidian rim.
write(
    "macos-app-icon-1024.svg",
    svg(
        "0 0 1024 1024",
        bg_defs("mac")
        + f'<rect x="100" y="100" width="824" height="824" rx="185" fill="url(#macbg)" stroke="{RIM}" stroke-width="6"/>'
        + place(body_main, tx_main, 512, 512, 520 / 176.0, WHITE, "url(#macdot)"),
    ),
)

# ---- Menu bar glyphs: 18 pt image, mark 16 pt tall, centred.
side = 188 * 18 / 16.0
cx, cy = 130.0, 128.0
vb = f"{cx - side / 2:.2f} {cy - side / 2:.2f} {side:.2f} {side:.2f}"


def tray(name, body, tx, colour, opacity=1.0):
    g = f'<g transform="translate({tx} 0)" opacity="{opacity}">{fill_solid(body, colour)}</g>'
    write(name, svg(vb, g))


tray("tray-waiting-template.svg", body_glyph, tx_glyph, "#000")       # empty pocket (monochrome template)
tray("tray-paused-template.svg", body_glyph, tx_glyph, "#000", 0.4)   # dimmed (monochrome template)
tray("tray-controlled.svg", body_small, tx_small, INDIGO)             # lit, Electric Indigo, not a template
print("wrote", sorted(os.listdir(OUT)))
