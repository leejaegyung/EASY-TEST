# 앱 아이콘: 남청 바탕 + 흰 봉투 + 초록 체크 배지 (메일 + 테스트 통과)
# 사용: python build/make-icon.py   → build/icon.png, build/icon.ico, resources/icon.png
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SS = 4  # 4배로 그려 줄여서 가장자리를 매끄럽게
N = 1024
W = N * SS
INK = (45, 79, 179, 255)  # 소인 잉크 남청 (main.css --accent)
PASS = (22, 163, 74, 255)  # Pass 초록 (main.css --pass-dot)
WHITE = (255, 255, 255, 255)


def s(v: float) -> float:
    return v * SS


def stroke(d: ImageDraw.ImageDraw, pts, w: float, fill) -> None:
    """굵은 꺾은선: 점을 촘촘히 찍어 끝과 꺾임을 둥글게"""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) / (w / 6)) + 1
        for i in range(n + 1):
            t = i / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=fill)


img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([s(64), s(64), s(960), s(960)], radius=s(210), fill=INK)

# 봉투와 접힘선
x0, y0, x1, y1 = s(220), s(330), s(804), s(730)
d.rounded_rectangle([x0, y0, x1, y1], radius=s(44), fill=WHITE)
stroke(d, [(x0 + s(40), y0 + s(40)), (s(512), s(560)), (x1 - s(40), y0 + s(40))], s(30), INK)

# 체크 배지 (바탕색 테두리로 봉투와 떼어 놓음)
cx, cy, r = s(760), s(700), s(150)
d.ellipse([cx - r - s(26), cy - r - s(26), cx + r + s(26), cy + r + s(26)], fill=INK)
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=PASS)
stroke(d, [(cx - s(66), cy + s(4)), (cx - s(16), cy + s(54)), (cx + s(70), cy - s(50))], s(40), WHITE)

icon = img.resize((N, N), Image.LANCZOS)
icon.save(ROOT / 'build' / 'icon.png')
icon.resize((512, 512), Image.LANCZOS).save(ROOT / 'resources' / 'icon.png')
icon.save(
    ROOT / 'build' / 'icon.ico',
    sizes=[(16, 16), (20, 20), (24, 24), (32, 32), (40, 40), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print('icon written')
