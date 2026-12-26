"""Read-only preflight for Chinese business Markdown and optional relation manifests."""
import argparse
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote
from relations import load

IMAGE = re.compile(r"!\[([^\]]*)\]\(([^)]+)\)")
LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
HEADING = re.compile(r"^#{1,6}\s+(.+)$")


def visible(line):
    return LINK.sub(r"\1", IMAGE.sub("", line)).replace("**", "").strip()


def inspect(path, limit, specs, chunks):
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    issues, paragraphs, images = [], [], []
    title, section, size, buf, appendix = "", "", 0, [], False

    def flush():
        if buf:
            paragraphs.append("".join(buf))
            buf.clear()

    def end_section():
        flush()
        if size > limit:
            issues.append(f"章节超过试切预算 {size}/{limit}　{section}")

    for n, line in enumerate(lines, 1):
        text = visible(line)
        heading = HEADING.match(text)
        if heading:
            end_section()
            section = heading[1].strip()
            if not title:
                title = section
            if section == "表结构与字段释义":
                appendix = True
            size = 0
        if "〔" in text or "〕" in text:
            issues.append(f"第{n}行仍有模板说明")
        if line.lstrip().startswith(("```","~~~")):
            issues.append(f"第{n}行含代码围栏")
        if not appendix and re.search(r"[A-Za-z?？`]", text):
            issues.append(f"第{n}行业务内容含英文、代码标记或问号")
        for alt,uri in IMAGE.findall(line):
            if re.search("[A-Za-z?？]", alt):
                issues.append(f"第{n}行图片标题含英文或问号")
            if "://" in uri or uri.startswith("//"):
                issues.append(f"第{n}行外部图片需单独回读")
            else:
                file = path.parent / unquote(uri)
                if not file.is_file() or not file.stat().st_size:
                    issues.append(f"第{n}行图片缺失或为空")
            if not appendix:
                images.append(alt)
        for _,uri in LINK.findall(IMAGE.sub("",line)):
            part = unquote(uri.split("#")[0])
            if part and ":" not in part and not part.startswith("//") and not (path.parent / part).exists():
                issues.append(f"第{n}行本地链接缺失")
        if heading or not text or text.startswith("|") or appendix:
            flush()
        else:
            plain = LINK.sub("", IMAGE.sub("",line)).replace("**","").strip()
            if plain:
                buf.append(plain)
        size += len(text) + (1 if text else 0)
    end_section()
    if not title or not paragraphs:
        issues.append("缺少功能名或独立正文")
    if not images:
        issues.append("业务区缺少关系图片")
    if specs:
        if any(spec["title"] != title for spec in specs):
            issues.append("关系清单与功能标题不匹配")
        if len(images) < len(specs):
            issues.append("业务区图片数量少于关系清单数")
    for k, fact in enumerate([row for spec in specs for row in spec["relations"]],1):
        if not any(fact["text"] in para for para in paragraphs):
            issues.append(f"分支{k}缺少独立正文或文字与底稿不同")
        if chunks is not None and not any(fact["text"] in part for part in chunks):
            issues.append(f"分支{k}未在任一实际片段中完整命中")
    return title,issues,len(images),len(paragraphs)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("target",type=Path)
    ap.add_argument("--budget",type=int,default=512)
    ap.add_argument("--spec",action="append",type=Path,default=[])
    ap.add_argument("--chunks",type=Path)
    args = ap.parse_args()
    files = ([args.target] if args.target.is_file() else
             sorted(f for f in args.target.rglob("*.md") if f.name not in ("目录.md","README.md")))
    if not files or args.budget < 1:
        ap.error("需要功能文档及正数预算")
    if (args.spec and len(files) != 1) or (args.chunks and not args.spec):
        ap.error("关系清单按单篇检查，实际片段须配合关系清单")
    specs = [load(p) for p in args.spec]
    chunks = None
    if args.chunks:
        chunks = json.loads(args.chunks.read_text(encoding="utf-8-sig"))
        if not isinstance(chunks,list) or not all(isinstance(s,str) for s in chunks):
            ap.error("片段应为该功能纯文字片段的字符串数组")
    counts = [0,0,0]
    seen = {}
    for f in files:
        title,issues,images,paras = inspect(f,args.budget,specs,chunks)
        if title in seen:
            issues.append(f"同名功能待核对 {seen[title]}")
        seen[title] = f
        counts[0]+=images
        counts[1]+=paras
        counts[2]+=len(issues)
        for issue in issues:
            print(f"{f}　{issue}")
    print(f"检查 {len(files)} 篇，图片 {counts[0]} 张，正文 {counts[1]} 段，待核对 {counts[2]} 项")
    return int(counts[2] > 0)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError,ValueError) as exc:
        sys.exit(str(exc))
