#!/usr/bin/env python3
"""生成微信小程序 tabBar 图标（81x81 透明 PNG，4x 超采样抗锯齿）。

用法：
    python scripts/generate_icons.py
依赖 Pillow（server/.venv 中已安装）。
输出：miniprogram/images/tab-<name>.png 与 tab-<name>-active.png，共 10 个文件。
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "miniprogram" / "images"
SIZE = 81
SS = 4  # 超采样倍数，缩放后得到平滑边缘
NORMAL = "#9AA9A2"
ACTIVE = "#0E9F6E"


def canvas():
    img = Image.new("RGBA", (SIZE * SS, SIZE * SS), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def line(draw, points, color, width=6):
    """画线并给两端加圆头，避免线稿图标出现生硬断口。"""
    w = int(width * SS)
    pts = [(int(x * SS), int(y * SS)) for x, y in points]
    draw.line(pts, fill=color, width=w, joint="curve")
    r = w // 2
    for x, y in (pts[0], pts[-1]):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def rrect(draw, box, radius, color, width=6):
    draw.rounded_rectangle(
        [int(v * SS) for v in box],
        radius=int(radius * SS),
        outline=color,
        width=int(width * SS),
    )


def circle(draw, box, color, width=6):
    draw.ellipse([int(v * SS) for v in box], outline=color, width=int(width * SS))


def dot(draw, cx, cy, radius, color):
    draw.ellipse(
        [
            int((cx - radius) * SS),
            int((cy - radius) * SS),
            int((cx + radius) * SS),
            int((cy + radius) * SS),
        ],
        fill=color,
    )


def arc(draw, box, start, end, color, width=6):
    draw.arc([int(v * SS) for v in box], start, end, fill=color, width=int(width * SS))


def draw_home(d, c):
    line(d, [(12, 38), (40.5, 15), (69, 38)], c, 6)
    rrect(d, [19, 35, 62, 66], 4, c, 6)
    rrect(d, [34, 48, 47, 66], 2, c, 5)


def draw_chart(d, c):
    line(d, [(14, 66), (68, 66)], c, 4)
    line(d, [(16, 54), (30, 42), (44, 48), (66, 26)], c, 6)
    dot(d, 30, 42, 3.5, c)
    dot(d, 44, 48, 3.5, c)
    dot(d, 66, 26, 4.5, c)


def draw_checkin(d, c):
    rrect(d, [15, 20, 66, 66], 7, c, 6)
    line(d, [(15, 33), (66, 33)], c, 5)
    line(d, [(28, 13), (28, 23)], c, 5)
    line(d, [(53, 13), (53, 23)], c, 5)
    line(d, [(27, 48), (37, 58), (56, 39)], c, 6)


def draw_book(d, c):
    # 摊开的食谱本：左右书页轮廓 + 书脊 + 页面文字线
    line(d, [(40.5, 20), (16, 17), (16, 63), (40.5, 66)], c, 6)
    line(d, [(40.5, 20), (65, 17), (65, 63), (40.5, 66)], c, 6)
    line(d, [(40.5, 20), (40.5, 66)], c, 5)
    line(d, [(23, 34), (34, 35)], c, 4)
    line(d, [(23, 46), (34, 47)], c, 4)
    line(d, [(47, 35), (58, 34)], c, 4)
    line(d, [(47, 47), (58, 46)], c, 4)


def draw_me(d, c):
    circle(d, [28, 15, 53, 40], c, 6)
    arc(d, [17, 43, 64, 90], 180, 360, c, 6)


ICONS = {
    "home": draw_home,
    "chart": draw_chart,
    "checkin": draw_checkin,
    "book": draw_book,
    "me": draw_me,
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    generated = []
    for name, painter in ICONS.items():
        for suffix, color in (("", NORMAL), ("-active", ACTIVE)):
            img, draw = canvas()
            painter(draw, color)
            img = img.resize((SIZE, SIZE), Image.LANCZOS)
            path = OUT / f"tab-{name}{suffix}.png"
            img.save(path, "PNG")
            generated.append(path)

    # 自检：尺寸、透明背景、非空像素
    for path in generated:
        with Image.open(path) as im:
            assert im.size == (SIZE, SIZE), f"{path.name} 尺寸错误"
            assert im.mode == "RGBA", f"{path.name} 缺少透明通道"
            alpha = im.getchannel("A")
            assert alpha.getbbox() is not None, f"{path.name} 全透明"
            coverage = 1 - alpha.histogram()[0] / (SIZE * SIZE)
            assert 0.02 < coverage < 0.75, f"{path.name} 覆盖率异常: {coverage:.2f}"
        print(f"  {path.relative_to(ROOT).as_posix()}  81x81  覆盖率 {coverage:.1%}")

    make_preview()
    print(f"生成完成：{len(generated)} 个图标 → {OUT.relative_to(ROOT).as_posix()}/")


def make_preview():
    """生成图标拼图，便于人工确认视觉效果（设计资产，不打包进小程序）。"""
    pad = 28
    cell = SIZE + pad
    sheet = Image.new("RGB", (cell * 5 + pad, cell * 2 + pad + 30), "#F5F8F6")
    draw = ImageDraw.Draw(sheet)
    for col, name in enumerate(ICONS):
        for row, suffix in enumerate(("", "-active")):
            icon = Image.open(OUT / f"tab-{name}{suffix}.png").convert("RGBA")
            x, y = pad + col * cell, pad + row * cell
            # 卡片底衬托透明图标
            draw.rounded_rectangle(
                [x - 8, y - 8, x + SIZE + 8, y + SIZE + 8],
                radius=16,
                fill="#FFFFFF",
            )
            sheet.paste(icon, (x, y), icon)
            draw.text((x, y + SIZE + 8), name + suffix, fill="#3D534A")
    preview = ROOT / "docs" / "icon-preview.png"
    sheet.save(preview, "PNG")
    print(f"  预览图 → {preview.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
