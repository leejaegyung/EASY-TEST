# 앱 아이콘: 흰 바탕 둥근 사각형 + 남청 소인(이중 원) + 가운데 체크 + 소인 물결선
import math, sys
from PIL import Image, ImageDraw
out = sys.argv[1]
N = 1024; SS = 4; W = N * SS
INK = (45, 79, 179, 255)
img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
s = lambda v: int(v * SS)
# 바탕
d.rounded_rectangle([s(64), s(64), s(960), s(960)], radius=s(200), fill=(250, 250, 250, 255), outline=(212, 212, 216, 255), width=s(12))
cx, cy = s(430), s(512)
# 물결선 (소인 오른쪽)
for k in (-1, 0, 1):
    y0 = cy + k * s(110)
    # 굵은 선은 원을 촘촘히 찍어 그린다 (PIL 굵은 꺾은선은 가장자리가 거칠다)
    for i in range(0, 1201):
        t = i / 1200
        x = cx + s(150) + t * s(290)
        y = y0 + math.sin(t * 2 * math.pi * 1.25) * s(22)
        rr = s(16)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=INK)
# 물결선이 원 안으로 들어오지 않게 원 안을 지움
R = s(300)
d.ellipse([cx - R - s(20), cy - R - s(20), cx + R + s(20), cy + R + s(20)], fill=(250, 250, 250, 255))
# 이중 원
d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=INK, width=s(44))
r2 = s(222)
d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], outline=INK, width=s(18))
# 체크
d.line([(cx - s(105), cy + s(6)), (cx - s(25), cy + s(88)), (cx + s(120), cy - s(80))], fill=INK, width=s(54), joint='curve')
for (x, y) in [(cx - s(105), cy + s(6)), (cx + s(120), cy - s(80))]:
    d.ellipse([x - s(27), y - s(27), x + s(27), y + s(27)], fill=INK)
img = img.resize((N, N), Image.LANCZOS)
img.save(f'{out}/icon.png')
img.resize((512, 512), Image.LANCZOS).save(f'{out}/icon-512.png')
img.save(f'{out}/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.resize((32, 32), Image.LANCZOS).resize((256, 256), Image.NEAREST).save(f'{out}/icon-32-preview.png')
