"""CMYK swatches from the marketing card plan (values 0-100)."""

from reportlab.lib.colors import CMYKColor


def cmyk(c: float, m: float, y: float, k: float) -> CMYKColor:
    return CMYKColor(c / 100, m / 100, y / 100, k / 100)


BG_PAGE = cmyk(95, 85, 45, 62)
BG_DEEP = cmyk(75, 68, 67, 90)
BG_PANEL = cmyk(73, 67, 66, 83)
BG_ELEVATED = cmyk(78, 65, 50, 55)
TEXT_PRIMARY = cmyk(2, 0, 0, 2)
TEXT_SECONDARY = cmyk(15, 6, 5, 0)
TEXT_TERTIARY = cmyk(35, 20, 15, 5)
ACCENT_BLUE = cmyk(76, 48, 0, 0)
ACCENT_BLUE_STRONG = cmyk(84, 62, 0, 0)
ACCENT_PURPLE = cmyk(35, 67, 0, 0)
ACCENT_CYAN = cmyk(50, 0, 15, 0)
ACCENT_AMBER = cmyk(0, 20, 95, 0)
QR_WHITE = cmyk(0, 0, 0, 0)

ACCENT_GRADIENT = [ACCENT_BLUE, ACCENT_BLUE_STRONG, ACCENT_PURPLE, ACCENT_CYAN]
GAME_ACCENTS = [
    ACCENT_PURPLE,
    ACCENT_BLUE,
    ACCENT_BLUE_STRONG,
    ACCENT_CYAN,
    ACCENT_BLUE,
    ACCENT_CYAN,
    ACCENT_BLUE_STRONG,
    ACCENT_AMBER,
    ACCENT_CYAN,
    ACCENT_AMBER,
]

DPI = 350
BLEED_W_IN = 3.6
BLEED_H_IN = 2.1
TRIM_W_IN = 3.5
TRIM_H_IN = 2.0
BLEED_IN = 0.05
SAFE_IN = 0.175

BLEED_W_PX = round(BLEED_W_IN * DPI)
BLEED_H_PX = round(BLEED_H_IN * DPI)
TRIM_W_PX = round(TRIM_W_IN * DPI)
TRIM_H_PX = round(TRIM_H_IN * DPI)
BLEED_PX = round(BLEED_IN * DPI)
SAFE_PX = round(SAFE_IN * DPI)
