"""Render verified business relations and print a matching Markdown fragment."""
import argparse
import json
import re
import sys
from pathlib import Path

KINDS = ("来源", "输入", "生成", "可选", "执行", "通知", "回写", "逆向", "查询", "用途", "例外")
FONTS = (
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "C:/Windows/Fonts/msyh.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
)


def load(path):
    spec = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(spec, dict) or not isinstance(spec.get("relations"), list) or not spec["relations"]:
        raise ValueError("需要非空的关系清单")
    title = spec.get("title")
    seen = set()
    for row in spec["relations"]:
        if not isinstance(row, dict) or row.get("kind") not in KINDS:
            raise ValueError("关系类型不正确")
        for value in [title, row.get("object"), row.get("action"), row.get("text")]:
            if not isinstance(value, str) or not value.strip() or re.search(r"[A-Za-z\r\n<>#`|？?]", value):
                raise ValueError(f"须为单行中文业务描述，检查 {value!r}")
        key = (row["kind"], row["object"], row["action"])
        if key in seen or row["text"] in seen:
            raise ValueError(f"重复分支 {key}")
        seen.update([key, row["text"]])
        if any(t not in row["text"] for t in (title, row["object"])):
            raise ValueError(f"正文需明确写出功能名和关联对象 {key}")
    return spec


def render(spec, output, font_path):
    from PIL import Image, ImageDraw, ImageFont
    path = font_path or next((f for f in FONTS if Path(f).is_file()), None)
    if not path:
        raise ValueError("请用 --font 指定支持中文的字体文件")
    large, medium, small = [ImageFont.truetype(str(path), s) for s in (41, 32, 27)]
    if bytes(medium.getmask("店")) == bytes(medium.getmask("单")):
        raise ValueError("字体不支持中文")
    title = spec["title"]
    if large.getlength(title) > 1300:
        raise ValueError("请缩短图中功能名")
    rows = []
    for r in spec["relations"]:
        if medium.getlength(r["object"]) > 466:
            raise ValueError("请缩短图中对象名称")
        lines = [""]
        for ch in r["action"]:
            if small.getlength(lines[-1]+ch) > 590:
                lines.append("")
            lines[-1] += ch
        rows.append((r, lines, max(100, 50 + 41 * len(lines))))
    height = 200 + sum(row[2]+14 for row in rows)
    if height > 2100:
        raise ValueError("按业务阶段分成多张关系图")
    im = Image.new("RGB", (1440, height), "#f0f5f8")
    draw = ImageDraw.Draw(im)
    draw.rounded_rectangle((32, 24, 1408, 116), 15, fill="#103d50")
    draw.text((66, 69), title, font=large, anchor="lm", fill="white")
    for x, label in [(108, "关系"), (302, "关联对象"), (767, "触发条件与处理结果")]:
        draw.text((x, 152), label, font=small, anchor="lm", fill="#456075")
    y = 181
    for r, lines, h in rows:
        mid = y+h//2
        kind = r["kind"]
        color = ("#245d93" if kind in ("来源","输入") else
                 "#94470d" if kind in ("回写","逆向","例外") else "#08685f")
        draw.rounded_rectangle((32,y,1408,y+h),14,fill="white",outline="#cbdde6",width=2)
        draw.rounded_rectangle((57,mid-29,211,mid+29),10,fill=color)
        draw.text((134,mid),kind,font=small,anchor="mm",fill="white")
        if kind != "例外":
            a,b = (286,227) if kind in ("来源","输入","查询") else (227,286)
            d = 1 if a < b else -1
            draw.line((a,mid,b,mid),fill=color,width=3)
            draw.polygon([(b,mid),(b-d*12,mid-9),(b-d*12,mid+9)],fill=color)
        draw.text((302,mid),r["object"],font=medium,anchor="lm",fill="#143245")
        draw.line((750,y+17,750,y+h-17),fill="#d6e4e8",width=2)
        for j,line in enumerate(lines):
            draw.text((770,mid+41*j-20*(len(lines)-1)),line,font=small,anchor="lm",fill="#25455c")
        y += h+14
    output.parent.mkdir(parents=True, exist_ok=True)
    im.save(output,format="PNG")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("spec",type=Path)
    parser.add_argument("png",type=Path)
    parser.add_argument("--font",type=Path)
    parser.add_argument("--level",default=3,choices=(2,3),type=int)
    args = parser.parse_args()
    spec = load(args.spec)
    if args.png.is_absolute() or args.png.suffix.lower() != ".png" or re.search(r"[()\s]",str(args.png)):
        parser.error("请使用相对正文目录的图片路径，避免空格和括号")
    if args.png.exists():
        parser.error("图片已存在，请在临时目录渲染并核对后再替换")
    render(spec,args.png,args.font)
    print(f"![{spec['title']}的业务关系]({args.png.as_posix()})")
    for row in spec["relations"]:
        print(f"\n{'#'*args.level} {row['object']}｜{row['action']}\n\n{row['text']}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, ImportError) as exc:
        sys.exit(str(exc))
