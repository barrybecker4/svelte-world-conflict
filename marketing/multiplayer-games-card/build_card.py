#!/usr/bin/env python3
"""Build print-ready multiplayer games marketing card (CMYK PDF + previews)."""

from __future__ import annotations

import io
from pathlib import Path

import qrcode
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

from colors import (
    ACCENT_GRADIENT,
    BG_PAGE,
    BG_PANEL,
    BLEED_H_IN,
    BLEED_H_PX,
    BLEED_IN,
    BLEED_W_IN,
    BLEED_W_PX,
    DPI,
    GAME_ACCENTS,
    SAFE_IN,
    TEXT_PRIMARY,
    TEXT_SECONDARY,
    TEXT_TERTIARY,
    cmyk,
)

SHADOW_CMYK = cmyk(50, 40, 40, 100)
SHADOW_RGB = (0, 0, 0)

# Layout — front: scaled hero + text zone with shadow
FRONT_TEXT_ZONE_IN = 0.40
FRONT_HERO_SCALE = 0.96
FRONT_TITLE_PT = 13
FRONT_SUBHEAD_PT = 9
FRONT_TITLE_FROM_BOTTOM_IN = 0.30
FRONT_SUBHEAD_FROM_BOTTOM_IN = 0.14

# Layout — back: explicit zones (inches from top unless noted)
BACK_HEADER_TOP_IN = 0.175
BACK_HEADER_PT = 8
BACK_LIST_TOP_IN = 0.33
BACK_ROW_H_IN = 0.115
BACK_GAME_PT = 6.5
BACK_COL1_X_IN = 0.175
BACK_COL2_X_IN = 1.22
BACK_GAME_ICON_IN = 0.085
BACK_LIST_RIGHT_IN = 2.48
BACK_QR_SIZE_IN = 0.88
BACK_QR_X_IN = 3.425 - BACK_QR_SIZE_IN
BACK_QR_TOP_IN = BLEED_H_IN - SAFE_IN - BACK_QR_SIZE_IN
BACK_FOOTER_SCAN_BOTTOM_IN = 0.38
BACK_FOOTER_URL_BOTTOM_IN = 0.24
BACK_FOOTER_AGPL_BOTTOM_IN = 0.10
BACK_FOOTER_SCAN_PT = 7
BACK_FOOTER_URL_PT = 6
BACK_FOOTER_AGPL_PT = 5.5
BACK_HEADER = '10 multiplayer games · barrybecker4.org'
BACK_QR_LABEL = 'Scan to play'
BACK_QR_PANEL_PAD_IN = 0.04

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets'
OUTPUT = ROOT / 'output'
PREVIEWS = OUTPUT / 'previews'

QR_URL = 'https://barrybecker4.org/programming-projects/multiplayer-games.html'
HERO_SOURCE = ASSETS / 'hero-constellation-source.png'
HERO_SIZED = ASSETS / 'hero-constellation-1260x735.png'
FONT_PATH = Path('/System/Library/Fonts/HelveticaNeue.ttc')
FONT_BOLD = 'HelveticaNeue-Bold'
FONT_REG = 'HelveticaNeue'
FONT_SEMI = 'HelveticaNeue-Medium'

GAMES_LEFT = [
    'Galactic Conflict',
    'World Conflict',
    'Galactopoly',
    'Into the Singularity',
    'Quantum Tic-tac-toe',
]

GAMES_RIGHT = [
    'Fermi Showdown',
    'Word Shake',
    'Capablanca Shogi Chess',
    'Tank Battle',
    'Depths & Dragons',
]


def register_fonts() -> None:
    if FONT_BOLD not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONT_PATH), subfontIndex=1))
    if FONT_REG not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(FONT_REG, str(FONT_PATH), subfontIndex=0))
    if FONT_SEMI not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(FONT_SEMI, str(FONT_PATH), subfontIndex=4))


def prepare_hero() -> Image.Image:
    src = Image.open(HERO_SOURCE).convert('RGB')
    target_ratio = BLEED_W_PX / BLEED_H_PX
    src_ratio = src.width / src.height
    if src_ratio > target_ratio:
        new_h = src.height
        new_w = int(new_h * target_ratio)
        left = (src.width - new_w) // 2
        cropped = src.crop((left, 0, left + new_w, new_h))
    else:
        new_w = src.width
        new_h = int(new_w / target_ratio)
        top = (src.height - new_h) // 2
        cropped = src.crop((0, top, new_w, top + new_h))
    sized = cropped.resize((BLEED_W_PX, BLEED_H_PX), Image.Resampling.LANCZOS)
    sized.save(HERO_SIZED, 'PNG', dpi=(DPI, DPI))
    return sized


def pil_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_PATH), size=size, index=1 if bold else 0)


def rgb_preview_color(cmyk_color) -> tuple[int, int, int]:
    return (
        round(255 * (1 - cmyk_color.cyan) * (1 - cmyk_color.black)),
        round(255 * (1 - cmyk_color.magenta) * (1 - cmyk_color.black)),
        round(255 * (1 - cmyk_color.yellow) * (1 - cmyk_color.black)),
    )


def cmyk_to_rgb(c: float, m: float, y: float, k: float) -> tuple[int, int, int]:
    c, m, y, k = c / 100, m / 100, y / 100, k / 100
    return (
        round(255 * (1 - c) * (1 - k)),
        round(255 * (1 - m) * (1 - k)),
        round(255 * (1 - y) * (1 - k)),
    )


def pt_to_pil(pt: float) -> int:
    return max(1, round(pt * DPI / 72))


def pdf_y_from_top(page_h: float, top_in: float, font_pt: float = 0) -> float:
    """ReportLab baseline y for a distance measured from the artboard top."""
    return page_h - top_in * inch - font_pt * 0.28


def compose_front_image(hero: Image.Image) -> Image.Image:
    """Scale hero into upper area; reserve bottom text zone on page background."""
    bg = cmyk_to_rgb(95, 85, 45, 62)
    out = Image.new('RGBA', (BLEED_W_PX, BLEED_H_PX), (*bg, 255))
    text_zone_px = round(FRONT_TEXT_ZONE_IN * DPI)
    hero_max_h = BLEED_H_PX - text_zone_px
    scale = min(BLEED_W_PX / hero.width, hero_max_h / hero.height) * FRONT_HERO_SCALE
    new_w = max(1, int(hero.width * scale))
    new_h = max(1, int(hero.height * scale))
    scaled = hero.resize((new_w, new_h), Image.Resampling.LANCZOS).convert('RGBA')
    x = (BLEED_W_PX - new_w) // 2
    y = max(0, (hero_max_h - new_h) // 2)
    out.paste(scaled, (x, y), scaled)

    overlay = Image.new('RGBA', out.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    blend_start = max(0, y + new_h - round(0.12 * DPI))
    for row in range(blend_start, BLEED_H_PX):
        t = (row - blend_start) / max(BLEED_H_PX - blend_start, 1)
        alpha = int(210 * (t ** 1.4))
        draw.line([(0, row), (BLEED_W_PX, row)], fill=(*bg, alpha))
    return Image.alpha_composite(out, overlay).convert('RGB')


def draw_text_shadow_pil(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
) -> None:
    x, y = xy
    for dx, dy in ((2, 2), (2, 1), (1, 2)):
        draw.text((x + dx, y + dy), text, fill=SHADOW_RGB, font=font)
    draw.text((x, y), text, fill=fill, font=font)


def draw_string_shadow_pdf(
    c: canvas.Canvas,
    x: float,
    y: float,
    text: str,
    font_name: str,
    font_size: float,
    fill,
) -> None:
    c.setFont(font_name, font_size)
    for dx, dy in ((0.8, -0.8), (0.8, 0.8), (0, -0.8)):
        c.setFillColor(SHADOW_CMYK)
        c.drawString(x + dx, y + dy, text)
    c.setFillColor(fill)
    c.drawString(x, y, text)


def make_qr_image(size_px: int) -> Image.Image:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=4,
    )
    qr.add_data(QR_URL)
    qr.make(fit=True)
    return qr.make_image(fill_color='white', back_color='#18181b').convert('RGB').resize(
        (size_px, size_px), Image.Resampling.NEAREST
    )


def draw_icon_pdf(c: canvas.Canvas, x: float, y: float, size: float, index: int) -> None:
    accent = GAME_ACCENTS[index]
    c.setStrokeColor(accent)
    c.setFillColor(accent)
    cx, cy = x + size / 2, y + size / 2
    if index in (0, 7):
        c.circle(cx, cy, size * 0.35, stroke=1, fill=0 if index == 0 else 1)
    elif index == 1:
        c.roundRect(x + 1, y + 2, size - 2, size - 4, 2, stroke=1, fill=0)
    elif index == 2:
        path = c.beginPath()
        path.moveTo(cx, y + 2)
        path.lineTo(x + size - 2, y + size - 2)
        path.lineTo(x + 2, y + size - 2)
        path.close()
        c.drawPath(path, stroke=1, fill=0)
    elif index == 3:
        c.line(x + 2, y + size - 3, cx, y + 3)
        c.line(cx, y + 3, x + size - 2, y + 4)
    elif index in (4, 6):
        step = size / (4 if index == 6 else 3)
        n = 4 if index == 6 else 3
        for i in range(n):
            for j in range(n):
                c.rect(x + i * step, y + j * step, step - 0.5, step - 0.5, stroke=1, fill=0)
    elif index == 5:
        c.line(x + 2, cy, x + size - 2, cy)
        c.setFont(FONT_REG, 5)
        c.drawString(x + 2, y + 2, '10n')
    elif index == 8:
        c.rect(x + 3, y + 5, size - 6, size - 9, stroke=0, fill=1)
    else:
        path = c.beginPath()
        path.moveTo(cx, y + 2)
        path.lineTo(x + size - 3, cy)
        path.lineTo(cx, y + size - 2)
        path.lineTo(x + 3, cy)
        path.close()
        c.drawPath(path, stroke=1, fill=0)


def draw_title_line_pdf(c: canvas.Canvas, x: float, y: float, font_size: float) -> None:
    c.setFont(FONT_BOLD, font_size)
    prefix = "Barry Becker's "
    draw_string_shadow_pdf(c, x, y, prefix, FONT_BOLD, font_size, TEXT_PRIMARY)
    x += c.stringWidth(prefix, FONT_BOLD, font_size)
    x = draw_gradient_word_pdf(c, 'Multiplayer', x, y, font_size)
    draw_string_shadow_pdf(c, x, y, 'Games', FONT_BOLD, font_size, TEXT_PRIMARY)


def draw_gradient_word_pdf(c: canvas.Canvas, word: str, x: float, y: float, font_size: float) -> float:
    c.setFont(FONT_BOLD, font_size)
    for i, ch in enumerate(word):
        t = i / max(len(word) - 1, 1)
        idx = min(int(t * (len(ACCENT_GRADIENT) - 1)), len(ACCENT_GRADIENT) - 2)
        local = (t * (len(ACCENT_GRADIENT) - 1)) - idx
        a, b = ACCENT_GRADIENT[idx], ACCENT_GRADIENT[idx + 1]
        color = type(a)(
            a.cyan + (b.cyan - a.cyan) * local,
            a.magenta + (b.magenta - a.magenta) * local,
            a.yellow + (b.yellow - a.yellow) * local,
            a.black + (b.black - a.black) * local,
        )
        c.setFillColor(color)
        c.drawString(x, y, ch)
        x += c.stringWidth(ch, FONT_BOLD, font_size)
    return x


def draw_front_text_pdf(c: canvas.Canvas) -> None:
    text_x = SAFE_IN * inch
    draw_title_line_pdf(c, text_x, FRONT_TITLE_FROM_BOTTOM_IN * inch, FRONT_TITLE_PT)
    sub = 'Play in your browser · No install · Real-time with friends'
    draw_string_shadow_pdf(
        c,
        text_x,
        FRONT_SUBHEAD_FROM_BOTTOM_IN * inch,
        sub,
        FONT_REG,
        FRONT_SUBHEAD_PT,
        TEXT_SECONDARY,
    )


def build_front_pdf(path: Path, hero: Image.Image) -> None:
    register_fonts()
    page_w = BLEED_W_IN * inch
    page_h = BLEED_H_IN * inch
    c = canvas.Canvas(str(path), pagesize=(page_w, page_h))
    c.setTitle('Barry Becker Multiplayer Games - Front')

    composited = compose_front_image(hero)
    hero_buf = io.BytesIO()
    composited.save(hero_buf, format='PNG', dpi=(DPI, DPI))
    hero_buf.seek(0)
    c.drawImage(
        ImageReader(hero_buf),
        0,
        0,
        width=page_w,
        height=page_h,
        preserveAspectRatio=False,
        mask='auto',
    )
    draw_front_text_pdf(c)
    c.showPage()
    c.save()


def build_back_pdf(path: Path, qr_img: Image.Image) -> None:
    register_fonts()
    page_w = BLEED_W_IN * inch
    page_h = BLEED_H_IN * inch
    c = canvas.Canvas(str(path), pagesize=(page_w, page_h))
    c.setTitle('Barry Becker Multiplayer Games - Back')
    c.setFillColor(BG_PAGE)
    c.rect(0, 0, page_w, page_h, stroke=0, fill=1)

    c.setFillColor(TEXT_PRIMARY)
    c.setFont(FONT_SEMI, BACK_HEADER_PT)
    c.drawString(
        SAFE_IN * inch,
        pdf_y_from_top(page_h, BACK_HEADER_TOP_IN, BACK_HEADER_PT),
        BACK_HEADER,
    )

    icon_size = BACK_GAME_ICON_IN * inch

    def draw_game_column(games: list[str], x_in: float, start_index: int) -> None:
        for i, name in enumerate(games):
            top_in = BACK_LIST_TOP_IN + i * BACK_ROW_H_IN
            baseline = pdf_y_from_top(page_h, top_in + BACK_GAME_PT / 72, BACK_GAME_PT)
            icon_y = pdf_y_from_top(page_h, top_in + BACK_GAME_ICON_IN, 0) - icon_size
            draw_icon_pdf(c, x_in * inch, icon_y, icon_size, start_index + i)
            c.setFillColor(TEXT_PRIMARY)
            c.setFont(FONT_REG, BACK_GAME_PT)
            c.drawString((x_in + 0.11) * inch, baseline, name)

    draw_game_column(GAMES_LEFT, BACK_COL1_X_IN, 0)
    draw_game_column(GAMES_RIGHT, BACK_COL2_X_IN, 5)

    qr_size = BACK_QR_SIZE_IN * inch
    qr_x = BACK_QR_X_IN * inch
    qr_y = SAFE_IN * inch
    panel_pad = BACK_QR_PANEL_PAD_IN * inch
    c.setFillColor(BG_PANEL)
    c.rect(
        qr_x - panel_pad,
        qr_y - panel_pad,
        qr_size + 2 * panel_pad,
        qr_size + 2 * panel_pad,
        stroke=0,
        fill=1,
    )
    qr_buf = io.BytesIO()
    qr_img.save(qr_buf, format='PNG')
    qr_buf.seek(0)
    c.drawImage(
        ImageReader(qr_buf),
        qr_x,
        qr_y,
        width=qr_size,
        height=qr_size,
        preserveAspectRatio=True,
        mask='auto',
    )

    c.setFillColor(TEXT_SECONDARY)
    c.setFont(FONT_SEMI, BACK_FOOTER_SCAN_PT)
    c.drawString(
        SAFE_IN * inch,
        BACK_FOOTER_SCAN_BOTTOM_IN * inch,
        BACK_QR_LABEL,
    )
    c.setFillColor(TEXT_TERTIARY)
    c.setFont(FONT_REG, BACK_FOOTER_URL_PT)
    c.drawString(
        SAFE_IN * inch,
        BACK_FOOTER_URL_BOTTOM_IN * inch,
        'barrybecker4.org/programming-projects/multiplayer-games.html',
    )
    c.setFont(FONT_REG, BACK_FOOTER_AGPL_PT)
    c.drawString(
        SAFE_IN * inch,
        BACK_FOOTER_AGPL_BOTTOM_IN * inch,
        'Made by Barry Becker · Open source (AGPL)',
    )
    c.showPage()
    c.save()


def draw_icon_pil(draw: ImageDraw.ImageDraw, x: int, y: int, size: int, index: int) -> None:
    fill = rgb_preview_color(GAME_ACCENTS[index])
    s = size
    if index == 0:
        draw.ellipse([x + 2, y + 2, x + s - 2, y + s - 2], outline=fill, width=2)
    elif index == 8:
        draw.rectangle([x + 3, y + 5, x + s - 3, y + s - 4], fill=fill)
    elif index == 6:
        step = s // 4
        for i in range(4):
            for j in range(4):
                draw.rectangle([x + i * step, y + j * step, x + (i + 1) * step - 1, y + (j + 1) * step - 1], outline=fill)
    else:
        draw.rectangle([x + 2, y + 2, x + s - 2, y + s - 2], outline=fill, width=2)


def build_preview_rgb(path: Path, side: str, hero: Image.Image, qr_img: Image.Image) -> None:
    img = Image.new('RGB', (BLEED_W_PX, BLEED_H_PX), cmyk_to_rgb(95, 85, 45, 62))

    def from_bottom(inches: float) -> int:
        return BLEED_H_PX - round(inches * DPI)

    if side == 'front':
        img = compose_front_image(hero)
        draw = ImageDraw.Draw(img)
        tx = round(SAFE_IN * DPI)
        title_y = from_bottom(FRONT_TITLE_FROM_BOTTOM_IN + FRONT_TITLE_PT / 72)
        subhead_y = from_bottom(FRONT_SUBHEAD_FROM_BOTTOM_IN + FRONT_SUBHEAD_PT / 72)
        draw_text_shadow_pil(
            draw,
            (tx, title_y),
            "Barry Becker's Multiplayer Games",
            pil_font(pt_to_pil(FRONT_TITLE_PT), bold=True),
            rgb_preview_color(TEXT_PRIMARY),
        )
        draw_text_shadow_pil(
            draw,
            (tx, subhead_y),
            'Play in your browser · No install · Real-time with friends',
            pil_font(pt_to_pil(FRONT_SUBHEAD_PT)),
            rgb_preview_color(TEXT_SECONDARY),
        )
    else:
        draw = ImageDraw.Draw(img)
        draw.text(
            (round(BACK_COL1_X_IN * DPI), round(BACK_HEADER_TOP_IN * DPI)),
            BACK_HEADER,
            fill=rgb_preview_color(TEXT_PRIMARY),
            font=pil_font(pt_to_pil(BACK_HEADER_PT), bold=True),
        )

        def col(games, x_in, start_idx):
            icon = round(BACK_GAME_ICON_IN * DPI)
            for i, name in enumerate(games):
                y = round((BACK_LIST_TOP_IN + i * BACK_ROW_H_IN) * DPI)
                draw_icon_pil(draw, round(x_in * DPI), y, icon, start_idx + i)
                draw.text(
                    (round((x_in + 0.11) * DPI), y),
                    name,
                    fill=rgb_preview_color(TEXT_PRIMARY),
                    font=pil_font(pt_to_pil(BACK_GAME_PT)),
                )

        col(GAMES_LEFT, BACK_COL1_X_IN, 0)
        col(GAMES_RIGHT, BACK_COL2_X_IN, 5)

        qr_s = round(BACK_QR_SIZE_IN * DPI)
        qr_x = round(BACK_QR_X_IN * DPI)
        qr_y = from_bottom(SAFE_IN + BACK_QR_SIZE_IN)
        pad = round(BACK_QR_PANEL_PAD_IN * DPI)
        draw.rectangle(
            [qr_x - pad, qr_y - pad, qr_x + qr_s + pad, qr_y + qr_s + pad],
            fill=cmyk_to_rgb(73, 67, 66, 83),
        )
        img.paste(qr_img.resize((qr_s, qr_s), Image.Resampling.NEAREST), (qr_x, qr_y))
        draw.text(
            (round(BACK_COL1_X_IN * DPI), from_bottom(BACK_FOOTER_SCAN_BOTTOM_IN + BACK_FOOTER_SCAN_PT / 72)),
            BACK_QR_LABEL,
            fill=rgb_preview_color(TEXT_SECONDARY),
            font=pil_font(pt_to_pil(BACK_FOOTER_SCAN_PT), bold=True),
        )
        draw.text(
            (round(BACK_COL1_X_IN * DPI), from_bottom(BACK_FOOTER_URL_BOTTOM_IN + BACK_FOOTER_URL_PT / 72)),
            'barrybecker4.org/programming-projects/multiplayer-games.html',
            fill=rgb_preview_color(TEXT_TERTIARY),
            font=pil_font(pt_to_pil(BACK_FOOTER_URL_PT)),
        )
        draw.text(
            (round(BACK_COL1_X_IN * DPI), from_bottom(BACK_FOOTER_AGPL_BOTTOM_IN + BACK_FOOTER_AGPL_PT / 72)),
            'Made by Barry Becker · Open source (AGPL)',
            fill=rgb_preview_color(TEXT_TERTIARY),
            font=pil_font(pt_to_pil(BACK_FOOTER_AGPL_PT)),
        )
    img.save(path, 'PNG', dpi=(DPI, DPI))


def write_illustrator_svgs() -> None:
    w_pt = BLEED_W_IN * 72
    h_pt = BLEED_H_IN * 72
    text_zone_pt = FRONT_TEXT_ZONE_IN * 72
    front_svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="{w_pt}pt" height="{h_pt}pt" viewBox="0 0 {w_pt} {h_pt}">
  <defs>
    <linearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0"/>
      <stop offset="55%" stop-color="#0f172a" stop-opacity="0"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0.88"/>
    </linearGradient>
    <filter id="textShadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0.6" dy="-0.6" stdDeviation="0.4" flood-color="#000000" flood-opacity="0.85"/>
    </filter>
  </defs>
  <title>Card Front</title>
  <rect width="100%" height="100%" fill="#0f172a"/>
  <image xlink:href="../assets/hero-constellation-1260x735.png" x="2%" y="0" width="96%" height="{100 - FRONT_TEXT_ZONE_IN / BLEED_H_IN * 100}%"/>
  <rect x="0" y="{h_pt - text_zone_pt}" width="{w_pt}" height="{text_zone_pt}" fill="url(#bottomFade)"/>
  <text filter="url(#textShadow)" x="{SAFE_IN * 72}" y="{h_pt - FRONT_TITLE_FROM_BOTTOM_IN * 72}" font-family="Helvetica Neue, Helvetica, Arial" font-weight="700" font-size="{FRONT_TITLE_PT}" fill="#f8fafc">Barry Becker&apos;s Multiplayer Games</text>
  <text filter="url(#textShadow)" x="{SAFE_IN * 72}" y="{h_pt - FRONT_SUBHEAD_FROM_BOTTOM_IN * 72}" font-family="Helvetica Neue, Helvetica, Arial" font-size="{FRONT_SUBHEAD_PT}" fill="#cbd5e1">Play in your browser · No install · Real-time with friends</text>
</svg>
'''
    (OUTPUT / 'card-front.svg').write_text(front_svg)

    lines = []
    for col, games in ((BACK_COL1_X_IN, GAMES_LEFT), (BACK_COL2_X_IN, GAMES_RIGHT)):
        for i, name in enumerate(games):
            yy = BACK_LIST_TOP_IN + i * BACK_ROW_H_IN
            lines.append(
                f'  <text x="{col * 72}" y="{yy * 72}" font-family="Helvetica Neue" font-size="{BACK_GAME_PT}" fill="#f8fafc">{name}</text>'
            )

    qr_x = BACK_QR_X_IN * 72
    qr_y = BACK_QR_TOP_IN * 72
    back_svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="{w_pt}pt" height="{h_pt}pt" viewBox="0 0 {w_pt} {h_pt}">
  <title>Card Back</title>
  <rect width="100%" height="100%" fill="#0f172a"/>
  <text x="{BACK_COL1_X_IN * 72}" y="{(BACK_HEADER_TOP_IN + BACK_HEADER_PT / 72) * 72}" font-family="Helvetica Neue" font-weight="600" font-size="{BACK_HEADER_PT}" fill="#f8fafc">{BACK_HEADER}</text>
{chr(10).join(lines)}
  <rect x="{qr_x - BACK_QR_PANEL_PAD_IN * 72}" y="{qr_y - BACK_QR_PANEL_PAD_IN * 72}" width="{(BACK_QR_SIZE_IN + 2 * BACK_QR_PANEL_PAD_IN) * 72}" height="{(BACK_QR_SIZE_IN + 2 * BACK_QR_PANEL_PAD_IN) * 72}" fill="#18181b"/>
  <image xlink:href="../assets/qr-code.png" x="{qr_x}" y="{qr_y}" width="{BACK_QR_SIZE_IN * 72}" height="{BACK_QR_SIZE_IN * 72}"/>
  <text x="{BACK_COL1_X_IN * 72}" y="{(BLEED_H_IN - BACK_FOOTER_SCAN_BOTTOM_IN) * 72}" font-family="Helvetica Neue" font-weight="600" font-size="{BACK_FOOTER_SCAN_PT}" fill="#cbd5e1">{BACK_QR_LABEL}</text>
  <text x="{BACK_COL1_X_IN * 72}" y="{(BLEED_H_IN - BACK_FOOTER_URL_BOTTOM_IN) * 72}" font-family="Helvetica Neue" font-size="{BACK_FOOTER_URL_PT}" fill="#94a3b8">barrybecker4.org/programming-projects/multiplayer-games.html</text>
  <text x="{BACK_COL1_X_IN * 72}" y="{(BLEED_H_IN - BACK_FOOTER_AGPL_BOTTOM_IN) * 72}" font-family="Helvetica Neue" font-size="{BACK_FOOTER_AGPL_PT}" fill="#94a3b8">Made by Barry Becker · Open source (AGPL)</text>
</svg>
'''
    (OUTPUT / 'card-back.svg').write_text(back_svg)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    print('Preparing hero image…')
    hero = prepare_hero()
    print('Generating QR code…')
    qr_img = make_qr_image(round(BACK_QR_SIZE_IN * DPI))
    qr_img.save(ASSETS / 'qr-code.png', 'PNG', dpi=(DPI, DPI))
    print('Building PDFs…')
    front_pdf = OUTPUT / 'card-front.pdf'
    back_pdf = OUTPUT / 'card-back.pdf'
    build_front_pdf(front_pdf, hero)
    build_back_pdf(back_pdf, qr_img)
    try:
        from PyPDF2 import PdfMerger
        combined = OUTPUT / 'card-both-sides.pdf'
        merger = PdfMerger()
        merger.append(str(front_pdf))
        merger.append(str(back_pdf))
        merger.write(str(combined))
        merger.close()
        print(f'Wrote {combined}')
    except ImportError:
        print('Install PyPDF2 to merge both sides: pip3 install PyPDF2')
    print('Building RGB previews…')
    build_preview_rgb(PREVIEWS / 'card-front-preview.png', 'front', hero, qr_img)
    build_preview_rgb(PREVIEWS / 'card-back-preview.png', 'back', hero, qr_img)
    print('Writing Illustrator SVG starters…')
    write_illustrator_svgs()
    print('Done.')


if __name__ == '__main__':
    main()
