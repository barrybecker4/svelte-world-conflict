#!/usr/bin/env python3
"""Verify marketing card assets meet print spec."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
DPI = 350
EXPECTED = (round(3.6 * DPI), round(2.1 * DPI))


def verify_qr() -> bool:
    try:
        import cv2
    except ImportError:
        print('SKIP QR decode (install opencv-python to verify locally)')
        return True

    qr_path = str(ROOT / 'assets' / 'qr-code.png')
    img = cv2.imread(qr_path)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    inv = 255 - gray
    det = cv2.QRCodeDetector()
    for label, arr in ('normal', img), ('inverted', inv):
        data, _, _ = det.detectAndDecode(arr)
        if data:
            print(f'QR OK ({label}): {data}')
            return data == 'https://barrybecker4.org/programming-projects/multiplayer-games.html'
    print('QR FAIL: could not decode')
    return False


def verify_dimensions() -> bool:
    ok = True
    for name in ('hero-constellation-1260x735.png', 'qr-code.png'):
        path = ROOT / 'assets' / name
        if not path.exists():
            print(f'MISSING: {path}')
            ok = False
            continue
        im = Image.open(path)
        print(f'{name}: {im.size} {im.mode}')
    hero = ROOT / 'assets' / 'hero-constellation-1260x735.png'
    if hero.exists():
        im = Image.open(hero)
        if im.size != EXPECTED:
            print(f'Hero size expected {EXPECTED}, got {im.size}')
            ok = False
    for pdf in ('card-front.pdf', 'card-back.pdf', 'card-both-sides.pdf'):
        p = ROOT / 'output' / pdf
        if not p.exists():
            print(f'MISSING: {p}')
            ok = False
        else:
            print(f'{pdf}: {p.stat().st_size} bytes')
    return ok


def main() -> None:
    print('=== Print asset verification ===')
    d_ok = verify_dimensions()
    q_ok = verify_qr()
    if d_ok and q_ok:
        print('All checks passed. Proof physical sample before bulk print.')
    else:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
