"""Draws the placeholder illustrations for the quote catalog (one per item / option).

    python3 tools/catalog_art.py   ->  app/public/catalog/<key>.png  (needs rsvg-convert)

Simple line drawings on the app's palette, so a customer can recognise each item at a glance until the
owner adds real product photos. Keys are referenced from backend/app/services/catalog_seed.py."""

import os
import subprocess
import sys

OUT = os.path.join(os.path.dirname(__file__), "..", "app", "public", "catalog")
INK, ORANGE, SOFT, BG, WHITE = "#111111", "#E8642C", "#FBE6DB", "#F4EFEA", "#FFFFFF"
GREY, LGREY, WOOD, DWOOD, BLUE = "#9C958E", "#D9D4CE", "#B07A45", "#7A4E26", "#8FC1E3"
S = f'stroke="{INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'


def svg(body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">'
            f'<rect width="200" height="200" rx="36" fill="{BG}"/>{body}</svg>')


def r(x, y, w, h, fill=WHITE, rx=6, sw=5):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round"/>'


def c(x, y, rad, fill=WHITE):
    return f'<circle cx="{x}" cy="{y}" r="{rad}" fill="{fill}" {S}/>'


def p(d, fill="none", width=5):
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>'


def ln(x1, y1, x2, y2, color=INK, w=5):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{w}" stroke-linecap="round"/>'


def dots(x, y, w, h, color, n=14, seed=1):
    out = []
    for i in range(n):
        dx = (i * 37 * seed) % (w - 10) + 5
        dy = (i * 53 + seed * 11) % (h - 10) + 5
        out.append(f'<circle cx="{x + dx}" cy="{y + dy}" r="3" fill="{color}"/>')
    return "".join(out)


def grid(x, y, w, h, n, fill):
    s = w / n
    cells = "".join(r(x + i * s, y + j * s * h / w, s, s * h / w, fill if (i + j) % 2 else WHITE, rx=0, sw=3) for i in range(n) for j in range(n))
    return cells


ART = {
    # structure and materials
    "cement": r(55, 40, 90, 125, "#E9E4DD", 14) + r(70, 70, 60, 30, ORANGE, 4) + ln(70, 125, 130, 125) + ln(70, 140, 115, 140),
    "steel": "".join(ln(40, 60 + i * 18, 160, 45 + i * 18, INK, 9) + ln(40, 60 + i * 18, 160, 45 + i * 18, ORANGE, 4) for i in range(5)) + r(85, 40, 14, 110, "none", 4),
    "bricks": "".join(r(30 + (j % 2) * 22 + i * 45, 45 + j * 28, 44, 26, ORANGE if (i + j) % 3 else "#D9653A", 3) for j in range(4) for i in range(3 - (j % 2))),
    "blocks": "".join(r(30 + (j % 2) * 35 + i * 70, 45 + j * 38, 68, 36, LGREY, 3) for j in range(3) for i in range(2 - (j % 2))),
    "concrete": r(30, 120, 140, 35, LGREY, 6) + p("M45 115 Q100 40 155 115 Z", "#BDB6AE") + ln(100, 60, 100, 40) + c(100, 36, 6, ORANGE),
    "waterproofing": p("M30 110 L100 50 L170 110", "none", 7) + r(45, 108, 110, 50, WHITE, 4) + p("M100 75 q-14 20 0 28 q14 -8 0 -28 Z", BLUE, 4),
    # electrical
    "wires": c(100, 100, 52, ORANGE) + c(100, 100, 34, BG) + c(100, 100, 18, ORANGE) + p("M150 110 Q175 140 150 165", "none", 5),
    "switch": r(45, 45, 110, 110, WHITE, 14) + r(62, 70, 32, 60, LGREY, 6) + r(106, 70, 32, 60, LGREY, 6) + r(66, 74, 24, 26, ORANGE, 4) + r(110, 100, 24, 26, ORANGE, 4),
    "socket": r(50, 50, 100, 100, WHITE, 14) + c(100, 85, 7, INK) + c(82, 118, 7, INK) + c(118, 118, 7, INK),
    "mcb": r(35, 45, 130, 110, LGREY, 10) + "".join(r(48 + i * 26, 70, 20, 60, WHITE, 3) + r(52 + i * 26, 82, 12, 14, ORANGE, 2) for i in range(4)),
    "light": ln(100, 30, 100, 70) + p("M60 95 L100 70 L140 95 Z", ORANGE) + c(100, 112, 16, "#FFE08A") + ln(100, 140, 100, 160, ORANGE, 4) + ln(76, 132, 64, 146, ORANGE, 4) + ln(124, 132, 136, 146, ORANGE, 4),
    # bathroom
    "wc_floor": r(55, 35, 90, 45, WHITE, 8) + p("M50 95 h100 q0 40 -35 52 v18 h-30 v-18 q-35 -12 -35 -52 Z", WHITE) + c(130, 57, 6, ORANGE),
    "wc_wall": ln(30, 30, 30, 170, LGREY, 10) + r(60, 40, 70, 40, LGREY, 6) + c(95, 60, 9, ORANGE) + p("M35 100 h110 q0 35 -40 45 h-70 Z", WHITE),
    "basin_wall": ln(30, 30, 30, 170, LGREY, 10) + p("M35 90 h120 q0 45 -60 45 q-60 0 -60 -45 Z", WHITE) + p("M110 90 v-30 h22", "none") + c(70, 108, 5, INK),
    "basin_counter": r(25, 120, 150, 22, "#3A3634", 4) + p("M55 120 q0 -38 45 -38 q45 0 45 38 Z", WHITE) + p("M100 82 v-30 h20", "none"),
    "shower": p("M60 160 v-110 h60", "none") + p("M115 50 h40 l-8 18 h-24 Z", LGREY) + "".join(ln(126 + i * 8, 78, 122 + i * 8, 96, BLUE, 4) for i in range(4)) + r(42, 115, 36, 22, ORANGE, 6),
    "shower_concealed": p("M60 50 h60", "none") + p("M115 50 h40 l-8 18 h-24 Z", LGREY) + "".join(ln(126 + i * 8, 78, 122 + i * 8, 96, BLUE, 4) for i in range(4)) + c(70, 125, 26, LGREY) + ln(70, 125, 84, 112, ORANGE, 6),
    "faucet": p("M50 60 q0 -20 25 -20 h35 v24 h-35 Z", LGREY) + p("M110 52 h30 l20 20", "none") + p("M60 64 v40 q0 25 30 30 h50", "none", 6),
    "bath_tiles": grid(35, 35, 130, 130, 5, "#D7E9F2"),
    "mirror": r(55, 30, 90, 110, "#D7E9F2", 45) + p("M80 60 l20 -12 M80 80 l35 -20", "none", 4) + ln(50, 165, 150, 165, INK, 8),
    # kitchen
    "granite": r(25, 75, 150, 45, "#3A3634", 6) + dots(25, 75, 150, 45, "#CFC6BD", 18, 2) + r(35, 120, 130, 45, LGREY, 4),
    "marble": r(25, 75, 150, 45, WHITE, 6) + p("M35 85 q30 18 60 4 t70 20", "none", 3) + r(35, 120, 130, 45, LGREY, 4),
    "quartz": r(25, 75, 150, 45, "#EFE6D8", 6) + dots(25, 75, 150, 45, WHITE, 12, 3) + r(35, 120, 130, 45, LGREY, 4),
    "sink_ss": r(30, 80, 140, 70, "#CFD3D6", 10) + r(45, 92, 50, 46, "#B4BAC0", 6) + r(105, 92, 50, 46, "#B4BAC0", 6) + p("M140 80 v-40 h-25 v15", "none"),
    "sink_quartz": r(30, 80, 140, 70, "#3A3634", 10) + r(48, 94, 104, 44, "#24211F", 8) + p("M140 80 v-40 h-25 v15", "none"),
    "tap": r(80, 150, 40, 14, LGREY, 4) + p("M100 150 v-80 q0 -30 30 -30 q25 0 25 25 v15", "none", 7) + ln(155, 85, 155, 100, BLUE, 5),
    "backsplash": grid(25, 30, 150, 90, 6, ORANGE) + r(25, 125, 150, 18, "#3A3634", 4),
    # doors and windows
    "main_door": r(55, 25, 90, 150, WOOD, 6) + r(68, 40, 64, 55, DWOOD, 4) + r(68, 105, 64, 55, DWOOD, 4) + c(132, 100, 5, "#F0C24B"),
    "lock": r(60, 70, 80, 95, "#F0C24B", 12) + p("M75 70 v-20 q0 -25 25 -25 q25 0 25 25 v20", "none", 7) + c(100, 110, 9, INK) + ln(100, 115, 100, 138, INK, 6),
    "flush_door": r(55, 25, 90, 150, "#EADFD2", 6) + c(130, 100, 5, INK),
    "panel_door": r(55, 25, 90, 150, WOOD, 6) + r(68, 38, 64, 40, DWOOD, 4) + r(68, 88, 64, 72, DWOOD, 4) + c(132, 84, 5, INK),
    "bath_door": r(55, 25, 90, 150, "#DCE8EE", 6) + ln(70, 50, 130, 50, WHITE, 6) + ln(70, 70, 130, 70, WHITE, 6) + c(130, 100, 5, INK),
    "window_upvc": r(35, 40, 130, 120, WHITE, 8) + r(48, 52, 50, 96, "#D7E9F2", 3) + r(102, 52, 50, 96, "#D7E9F2", 3),
    "window_wood": r(35, 40, 130, 120, WOOD, 8) + r(48, 52, 50, 96, "#D7E9F2", 3) + r(102, 52, 50, 96, "#D7E9F2", 3) + ln(100, 40, 100, 160, DWOOD, 6),
    "grill": r(35, 40, 130, 120, "#D7E9F2", 8) + "".join(ln(55 + i * 22, 40, 55 + i * 22, 160) for i in range(5)) + ln(35, 100, 165, 100),
    # flooring
    "tiles_floor": p("M20 160 L60 70 H140 L180 160 Z", WHITE) + p("M100 70 L100 160 M40 115 H160 M80 70 L60 160 M120 70 L140 160", "none", 3),
    "granite_floor": p("M20 160 L60 70 H140 L180 160 Z", "#4A4542") + dots(50, 80, 100, 70, "#CFC6BD", 16, 4),
    "marble_floor": p("M20 160 L60 70 H140 L180 160 Z", WHITE) + p("M50 140 q40 -30 70 -10 t50 -40", "none", 3),
    "stairs": p("M30 165 V135 H65 V105 H100 V75 H135 V45 H170 V165 Z", "#7FA38B"),
    "railing": ln(30, 70, 170, 70, INK, 8) + "".join(ln(45 + i * 27, 70, 45 + i * 27, 160, GREY, 5) for i in range(6)) + ln(30, 160, 170, 160),
    "terrace": p("M20 160 L60 80 H140 L180 160 Z", "#D9653A") + p("M100 80 L100 160 M40 120 H160 M80 80 L60 160 M120 80 L140 160", "none", 3) + c(160, 45, 16, "#FFC94A"),
    # painting
    "paint_in": r(50, 40, 90, 40, ORANGE, 12) + p("M140 60 h15 v40 h-55 v25", "none") + r(90, 125, 20, 45, INK, 6),
    "paint_out": p("M30 95 L100 40 L170 95", "none", 6) + r(45, 95, 110, 70, ORANGE, 4) + r(88, 120, 24, 45, WHITE, 3),
    "polish": r(40, 30, 70, 140, WOOD, 6) + p("M120 120 l35 -35 l15 15 l-35 35 Z", "#F0C24B") + ln(150, 90, 170, 70, INK, 7),
    # water
    "pipes": p("M30 70 H120 Q150 70 150 100 V170", "none", 16) + p("M30 70 H120 Q150 70 150 100 V170", "none", 6).replace(INK, "#F3F3F3"),
    "tank_pvc": r(55, 50, 90, 110, "#2F2C2A", 24) + r(80, 38, 40, 14, "#2F2C2A", 4) + ln(60, 90, 140, 90, GREY, 3) + ln(60, 120, 140, 120, GREY, 3),
    "tank_rcc": r(40, 60, 120, 95, LGREY, 4) + r(85, 48, 30, 12, LGREY, 2) + ln(40, 95, 160, 95, GREY, 3),
    # add-ons
    "sump": ln(20, 80, 180, 80, "#7A5A3A", 8) + r(45, 85, 110, 80, LGREY, 4) + r(55, 115, 90, 40, BLUE, 2) + r(85, 66, 30, 14, GREY, 3),
    "borewell": ln(20, 80, 180, 80, "#7A5A3A", 8) + r(88, 40, 24, 130, LGREY, 3) + p("M88 170 l12 15 l12 -15", BLUE) + c(100, 40, 14, ORANGE),
    "septic": r(30, 110, 140, 50, LGREY, 6) + c(100, 90, 30, GREY) + c(100, 90, 18, LGREY),
    "rwh": p("M40 60 q15 -25 40 -15 q15 -20 40 -5 q25 -5 30 20 Z", WHITE) + "".join(ln(60 + i * 25, 80, 55 + i * 25, 98, BLUE, 5) for i in range(4)) + r(60, 120, 80, 45, LGREY, 4) + r(70, 140, 60, 20, BLUE, 2),
    "compound": "".join(r(25 + i * 50, 80, 48, 70, LGREY, 2) for i in range(3)) + ln(20, 80, 180, 80, INK, 7) + ln(20, 155, 180, 155),
    "gate": r(30, 60, 140, 100, "none", 4) + "".join(ln(45 + i * 22, 60, 45 + i * 22, 160) for i in range(6)) + ln(100, 55, 100, 165, ORANGE, 6),
    "pavers": "".join(r(25 + (j % 2) * 15 + i * 38, 55 + j * 30, 36, 28, "#C9B9A6" if (i + j) % 2 else "#B9A78F", 3) for j in range(4) for i in range(4 - (j % 2))),
    "eb_panel": r(55, 35, 90, 130, LGREY, 8) + p("M108 60 L88 100 H108 L94 140 L126 92 H106 L118 60 Z", ORANGE, 3),
    "ups": r(45, 60, 110, 90, "#3A3634", 10) + r(65, 48, 20, 12, GREY, 2) + r(115, 48, 20, 12, GREY, 2) + p("M100 80 L88 106 H104 L94 130", "none", 6).replace(INK, ORANGE),
    "cctv": p("M40 70 L140 55 L150 90 L50 105 Z", WHITE) + c(140, 75, 10, INK) + ln(80, 100, 80, 150) + ln(55, 150, 105, 150),
    "solar": p("M30 120 L70 50 H160 L120 120 Z", "#355C8C") + p("M50 85 H140 M98 50 L60 120 M130 50 L92 120", "none", 3).replace(INK, WHITE) + r(120, 125, 50, 35, WHITE, 12),
    "pest": p("M100 60 q30 0 30 40 q0 40 -30 40 q-30 0 -30 -40 q0 -40 30 -40 Z", WOOD) + ln(60, 90, 40, 80) + ln(140, 90, 160, 80) + ln(60, 120, 40, 130) + ln(140, 120, 160, 130) + ln(35, 165, 165, 35, ORANGE, 9),
    "elevation": r(35, 60, 130, 105, WHITE, 4) + r(35, 60, 40, 105, ORANGE, 4) + r(90, 80, 25, 25, "#D7E9F2", 3) + r(125, 80, 25, 25, "#D7E9F2", 3) + r(100, 125, 30, 40, WOOD, 3) + ln(25, 60, 175, 60, INK, 8),
    "points": r(30, 60, 66, 80, WHITE, 10) + r(42, 76, 18, 46, LGREY, 4) + r(44, 80, 14, 18, ORANGE, 3) + r(66, 76, 18, 46, LGREY, 4) + r(68, 100, 14, 18, ORANGE, 3)
              + r(104, 60, 66, 80, WHITE, 10) + c(137, 85, 6, INK) + c(126, 112, 6, INK) + c(148, 112, 6, INK),
}


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for key, body in ART.items():
        dst = os.path.join(OUT, f"{key}.png")
        subprocess.run(["rsvg-convert", "-w", "256", "-h", "256", "-o", dst], input=svg(body).encode(), check=True)
    print(f"{len(ART)} illustrations -> {os.path.abspath(OUT)}")


if __name__ == "__main__":
    sys.exit(main())
