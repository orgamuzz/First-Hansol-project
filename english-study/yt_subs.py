"""YouTube 영상에서 영어 자막을 뽑아 쉐도잉용 텍스트로 만드는 스크립트.

1단계: 영상에 자막 트랙(직접 올린 자막 또는 자동 생성 자막)이 있으면 그것을 그대로 받는다. 가장 정확하다.
2단계: 자막 트랙이 없거나 --ocr 을 주면, 영상을 받아 N초마다 화면 아래쪽을 캡처하고
       OCR로 글자를 읽는다(화면에 박혀 있는 자막용).

사용 예:
  python yt_subs.py "https://youtu.be/wLG5V-Ociig"
  python yt_subs.py "https://youtu.be/wLG5V-Ociig" --ocr --interval 1.5
  python yt_subs.py 내영상.mp4 --ocr          # 이미 받아 둔 영상 파일도 된다

준비물:
  pip install -U yt-dlp rapidocr-onnxruntime
  ffmpeg  (Windows: winget install ffmpeg / Mac: brew install ffmpeg)
"""
import argparse
import difflib
import html
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def ts(sec: float) -> str:
    sec = int(sec)
    return f"{sec // 60:02d}:{sec % 60:02d}"


def is_url(s: str) -> bool:
    return s.startswith("http://") or s.startswith("https://")


# ---------- 1단계: 자막 트랙 ----------

def vtt_time(t: str) -> float:
    parts = t.replace(",", ".").split(":")
    parts = [float(p) for p in parts]
    while len(parts) < 3:
        parts.insert(0, 0.0)
    h, m, s = parts
    return h * 3600 + m * 60 + s


def parse_vtt(text: str):
    """VTT를 (시작초, 문장) 목록으로. 자동 자막의 '굴러가는' 중복 줄을 없앤다."""
    cues = []
    blocks = re.split(r"\n\s*\n", text.replace("\r", ""))
    for b in blocks:
        lines = b.strip().split("\n")
        for i, line in enumerate(lines):
            m = re.match(r"([\d:.,]+)\s+-->\s+([\d:.,]+)", line)
            if m:
                body = " ".join(lines[i + 1:])
                body = re.sub(r"<[^>]+>", "", body)        # <c>, <00:00:01.000> 태그 제거
                body = html.unescape(body).strip()
                if body:
                    cues.append((vtt_time(m.group(1)), body))
                break
    out, seen_tail = [], ""
    for start, body in cues:
        # 자동 자막은 앞 줄을 다시 보여 주므로, 이미 나온 부분은 뺀다
        if seen_tail and body.startswith(seen_tail):
            body = body[len(seen_tail):].strip()
        if not body or (out and body == out[-1][1]):
            continue
        out.append((start, body))
        seen_tail = body
    return out


def get_caption_track(url: str, workdir: Path, lang: str):
    cmd = [
        sys.executable, "-m", "yt_dlp", "--skip-download",
        "--write-subs", "--write-auto-subs",
        "--sub-langs", f"{lang},{lang}-orig,{lang}.*",
        "--sub-format", "vtt",
        "-o", str(workdir / "sub.%(ext)s"), url,
    ]
    subprocess.run(cmd, check=False)
    files = sorted(workdir.glob("sub*.vtt"))
    # 사람이 올린 자막(파일명에 orig/auto 표시가 없는 쪽)을 우선한다
    files.sort(key=lambda p: ("orig" in p.name, len(p.name)))
    if not files:
        return None
    print(f"자막 트랙 사용: {files[0].name}")
    return parse_vtt(files[0].read_text(encoding="utf-8", errors="ignore"))


# ---------- 2단계: 캡처 + OCR ----------

def download_video(url: str, workdir: Path) -> Path:
    out = workdir / "video.mp4"
    subprocess.run([
        sys.executable, "-m", "yt_dlp",
        "-f", "bv*[height<=720][ext=mp4]/bv*[height<=720]/b",
        "-o", str(out), url,
    ], check=True)
    if not out.exists():
        cands = list(workdir.glob("video.*"))
        if not cands:
            sys.exit("영상을 받지 못했어요.")
        out = cands[0]
    return out


def extract_frames(video: Path, frames: Path, interval: float, crop: float):
    frames.mkdir(exist_ok=True)
    top = 1 - crop
    vf = f"fps=1/{interval},crop=iw:ih*{crop}:0:ih*{top}"
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-i", str(video),
        "-vf", vf, str(frames / "f_%05d.png"),
    ], check=True)
    return sorted(frames.glob("f_*.png"))


def clean(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text if re.search(r"[A-Za-z]{2,}", text) else ""


def join_boxes(result):
    """OCR 상자를 줄 단위로 묶어 위→아래, 왼쪽→오른쪽 순서로 이어 붙인다."""
    boxes = []
    for pts, txt, conf in result:
        if float(conf) < 0.5:
            continue
        ys = [p[1] for p in pts]
        boxes.append(((min(ys) + max(ys)) / 2, max(ys) - min(ys), min(p[0] for p in pts), txt))
    boxes.sort()
    lines = []
    for cy, h, x, txt in boxes:
        if lines and abs(lines[-1][0] - cy) < h * 0.6:
            lines[-1][1].append((x, txt))
        else:
            lines.append([cy, [(x, txt)]])
    return " ".join(" ".join(t for _, t in sorted(items)) for _, items in lines)


def ocr_frames(paths, interval: float):
    try:
        from rapidocr_onnxruntime import RapidOCR
    except ImportError:
        sys.exit("pip install rapidocr-onnxruntime 를 먼저 실행해 주세요.")
    engine = RapidOCR()
    out = []
    for i, p in enumerate(paths):
        result, _ = engine(str(p))
        text = clean(join_boxes(result or []))
        sec = i * interval
        if not text:
            continue
        if out and difflib.SequenceMatcher(None, out[-1][1].lower(), text.lower()).ratio() > 0.8:
            # 같은 자막이 계속 떠 있는 프레임: 더 긴 쪽을 남긴다
            if len(text) > len(out[-1][1]):
                out[-1] = (out[-1][0], text)
            continue
        out.append((sec, text))
        print(f"[{ts(sec)}] {text}")
    return out


# ---------- 출력 ----------

def write_outputs(lines, base: Path):
    txt = base.with_suffix(".txt")
    txt.write_text("\n".join(f"[{ts(s)}] {t}" for s, t in lines) + "\n", encoding="utf-8")
    plain = base.with_name(base.name + "_plain.txt")
    plain.write_text(" ".join(t for _, t in lines) + "\n", encoding="utf-8")
    print(f"\n저장: {txt}\n저장: {plain}  ({len(lines)}줄)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", help="YouTube 주소 또는 영상 파일 경로")
    ap.add_argument("--ocr", action="store_true", help="자막 트랙 대신 화면 캡처 + OCR 사용")
    ap.add_argument("--interval", type=float, default=2.0, help="몇 초마다 캡처할지 (기본 2초)")
    ap.add_argument("--crop", type=float, default=0.3, help="화면 아래쪽 몇 %%를 읽을지 (기본 0.3 = 아래 30%%)")
    ap.add_argument("--lang", default="en", help="자막 언어 (기본 en)")
    ap.add_argument("--out", default="subtitles", help="결과 파일 이름 (기본 subtitles)")
    a = ap.parse_args()

    work = Path(tempfile.mkdtemp(prefix="ytsubs_"))
    try:
        lines = None
        if is_url(a.source) and not a.ocr:
            lines = get_caption_track(a.source, work, a.lang)
            if not lines:
                print("자막 트랙이 없어서 캡처 + OCR로 넘어갑니다.")
        if not lines:
            if not shutil.which("ffmpeg"):
                sys.exit("ffmpeg 를 먼저 설치해 주세요.")
            video = download_video(a.source, work) if is_url(a.source) else Path(a.source)
            frames = extract_frames(video, work / "frames", a.interval, a.crop)
            print(f"캡처 {len(frames)}장, OCR 중...")
            lines = ocr_frames(frames, a.interval)
        if not lines:
            sys.exit("글자를 찾지 못했어요. --crop 0.5 처럼 읽는 영역을 넓혀 보세요.")
        write_outputs(lines, Path(a.out))
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
