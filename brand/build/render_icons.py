#!/usr/bin/env python3
"""Render the 2026 Modern Black + Pure White + Electric Indigo icons from the master antialiased masks.
Produces Android icons, splash, favicon, macOS AppIcon.iconset, and Electric Indigo tray icons."""
import math
import pathlib
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[2]
APP_ASSETS = ROOT / "app/assets"
TRAY_DIR = ROOT / "brand/kit/dist/tray"
ICONSET = ROOT / "brand/kit/dist/macos/AppIcon.iconset"


def lerp(a, b, t):
    return int(round(a + (b - a) * t))


def make_obsidian_bg(size):
    """Deep diagonal obsidian gradient (#161622 -> #09090B)."""
    im = Image.new("RGBA", (size, size))
    px = im.load()
    denom = max(1, 2 * (size - 1))
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            r = lerp(0x16, 0x09, t)
            g = lerp(0x16, 0x09, t)
            b = lerp(0x22, 0x0B, t)
            px[x, y] = (r, g, b, 255)
    return im


def split_components(alpha_img):
    """Split a grayscale alpha mask into its two connected components: larger = P mark, smaller = pocket dot."""
    w, h = alpha_img.size
    a = alpha_img.load()
    visited = [[False] * w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if a[x, y] > 0 and not visited[y][x]:
                q = deque([(x, y)])
                visited[y][x] = True
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and a[nx, ny] > 0:
                            visited[ny][nx] = True
                            q.append((nx, ny))
                comps.append(pts)
    comps.sort(key=len, reverse=True)
    assert len(comps) >= 2, f"expected P + dot components, found {len(comps)}"
    p_mask = Image.new("L", (w, h), 0)
    dot_mask = Image.new("L", (w, h), 0)
    pm, dm = p_mask.load(), dot_mask.load()
    for x, y in comps[0]:
        pm[x, y] = a[x, y]
    for pts in comps[1:]:
        for x, y in pts:
            dm[x, y] = a[x, y]
    return p_mask, dot_mask


def colour_duotone(alpha_img, with_glow=True):
    """Render pure white P + Electric Indigo dot (with subtle indigo glow) onto transparent RGBA."""
    w, h = alpha_img.size
    p_mask, dot_mask = split_components(alpha_img)

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    # Subtle ambient Electric Indigo glow around the pocket dot
    if with_glow:
        glow_mask = dot_mask.filter(ImageFilter.GaussianBlur(radius=w * 0.045))
        glow = Image.new("RGBA", (w, h), (0x63, 0x66, 0xF1, 0))
        gp = glow.load()
        gm = glow_mask.load()
        for y in range(h):
            for x in range(w):
                ga = int(gm[x, y] * 0.42)
                if ga:
                    gp[x, y] = (0x63, 0x66, 0xF1, ga)
        out = Image.alpha_composite(out, glow)

    # Pure white P with a subtle top-to-bottom sheen (#FFFFFF -> #E6E6F0)
    p_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pp = p_layer.load()
    pm = p_mask.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = lerp(0xFF, 0xE6, t)
        g = lerp(0xFF, 0xE6, t)
        b = lerp(0xFF, 0xF0, t)
        for x in range(w):
            av = pm[x, y]
            if av:
                pp[x, y] = (r, g, b, av)
    out = Image.alpha_composite(out, p_layer)

    # Electric Indigo dot with crisp highlight (#818CF8 -> #4F46E5)
    bbox = dot_mask.getbbox()
    dx0, dy0, dx1, dy1 = bbox
    cx = dx0 + (dx1 - dx0) * 0.35
    cy = dy0 + (dy1 - dy0) * 0.30
    rad = max(1.0, math.hypot(dx1 - dx0, dy1 - dy0) * 0.72)
    d_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dp = d_layer.load()
    dm = dot_mask.load()
    for y in range(dy0, dy1):
        for x in range(dx0, dx1):
            av = dm[x, y]
            if av:
                t = min(1.0, math.hypot(x - cx, y - cy) / rad)
                r = lerp(0x81, 0x4F, t)
                g = lerp(0x8C, 0x46, t)
                b = lerp(0xF8, 0xE5, t)
                dp[x, y] = (r, g, b, av)
    return Image.alpha_composite(out, d_layer)


def make_macos_tile(mark_rgba):
    """Compose the 1024x1024 Big Sur squircle tile with obsidian gradient, crisp rim, and centered mark."""
    size = 1024
    bg = make_obsidian_bg(size)
    # Big Sur squircle rounded rect: 824x824 centered at (512, 512), radius 185
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([100, 100, 924, 924], radius=185, fill=255)
    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    tile.paste(bg, (0, 0), mask)

    # Subtle crisp rim inside the squircle
    rim = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle([103, 103, 921, 921], radius=182, outline=(0x2C, 0x2C, 0x3D, 255), width=6)
    tile = Image.alpha_composite(tile, rim)

    # Scale mark nicely inside the 824 tile
    m = mark_rgba.resize((740, 740), Image.Resampling.LANCZOS)
    off = (size - 740) // 2
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    layer.paste(m, (off, off))
    return Image.alpha_composite(tile, layer)


def main():
    # 1. Splash icon & master 1024 mark from existing splash-icon.png alpha
    splash_src = Image.open(APP_ASSETS / "splash-icon.png").convert("RGBA")
    mark_1024 = colour_duotone(splash_src.getchannel("A"), with_glow=True)
    mark_1024.save(APP_ASSETS / "splash-icon.png")

    # 2. Android adaptive foreground (512x512 RGBA) & background (512x512 RGB)
    fg_src = Image.open(APP_ASSETS / "android-icon-foreground.png").convert("RGBA")
    fg_512 = colour_duotone(fg_src.getchannel("A"), with_glow=True)
    fg_512.save(APP_ASSETS / "android-icon-foreground.png")

    bg_512 = make_obsidian_bg(512).convert("RGB")
    bg_512.save(APP_ASSETS / "android-icon-background.png")

    # 3. Main app icon (1024x1024 RGB) & favicon (48x48 RGBA)
    icon_full = Image.alpha_composite(make_obsidian_bg(1024), mark_1024)
    icon_full.convert("RGB").save(APP_ASSETS / "icon.png")
    icon_full.resize((48, 48), Image.Resampling.LANCZOS).save(APP_ASSETS / "favicon.png")

    # 4. macOS AppIcon.iconset
    mac_1024 = make_macos_tile(mark_1024)
    mac_sizes = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for fname, sz in mac_sizes:
        mac_1024.resize((sz, sz), Image.Resampling.LANCZOS).save(ICONSET / fname)
    mac_1024.save(
        ICONSET.parent / "AppIcon.icns",
        format="ICNS",
        sizes=[(16, 16), (32, 32), (64, 64), (128, 128), (256, 256), (512, 512), (1024, 1024)],
    )

    # 5. Electric Indigo controlled tray icons (preserving exact antialiased alpha)
    for fname in ("tray-controlled.png", "tray-controlled@2x.png", "tray-controlled@3x.png"):
        p = TRAY_DIR / fname
        im = Image.open(p).convert("RGBA")
        alpha = im.getchannel("A")
        recoloured = Image.new("RGBA", im.size, (0x63, 0x66, 0xF1, 255))
        recoloured.putalpha(alpha)
        recoloured.save(p)

    print("Rendered all 2026 Modern Black + White + Electric Indigo icons successfully.")


if __name__ == "__main__":
    main()
