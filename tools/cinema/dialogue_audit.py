"""File-only audit. Use the existing local Faster Whisper environment for ASR."""

import argparse
import json
import re
import subprocess
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from dialogue import ROOT, WORK, lines
from scipy.signal import find_peaks


def decode(path, rate=24000):
    data = subprocess.check_output(
        ["ffmpeg", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"]
    )
    return np.frombuffer(data, dtype="<f4")


def bounds(samples, rate=24000):
    step = rate // 200
    rms = np.sqrt(np.mean(np.square(samples[: len(samples) // step * step].reshape(-1, step)), axis=1))
    audible = np.flatnonzero(rms > max(0.00024, rms.max() * 0.0056))
    if not len(audible):
        raise ValueError("No signal")
    return int(audible[0] * step), int((audible[-1] + 1) * step)


def pitch(samples, rate=24000):
    # Track the first strong autocorrelation peak in voiced frames. A local
    # normalization avoids the usual high-frequency bias on short windows.
    phase = []
    samples = samples.astype(float)
    for first in range(0, len(samples) - 1280, 240):
        frame = samples[first : first + 1280]
        if np.mean(frame**2) < (np.max(np.abs(samples)) * 0.034) ** 2:
            continue
        frame = frame - np.mean(frame)
        power = np.r_[0, (frame**2).cumsum()]
        lag = np.arange(1, rate // 61)
        ac = np.correlate(frame, frame, mode="full")[len(frame) - 1 + lag]
        ac /= np.sqrt(np.maximum(1e-16, (power[-1] - power[lag]) * power[-1 - lag]))
        peaks = find_peaks(ac, height=0.50)[0]
        peaks = peaks[peaks > rate // 330]
        if len(peaks):
            idx = peaks[ac[peaks] >= 0.88 * np.max(ac[peaks])][0]
            phase.append(rate / lag[idx])
    return [round(float(n), 1) for n in np.percentile(phase or [0], [10, 50, 90])]


def compare(text, result):
    def normalize(s):
        s = s.replace("1", "일").replace("3", "세")
        return unicodedata.normalize("NFD", re.sub("[^가-힣]", "", s))

    return round(SequenceMatcher(None, normalize(text), normalize(result)).ratio(), 3)


def audit(paths, size, report):
    from faster_whisper import WhisperModel

    hub = Path.home() / ".cache/huggingface/hub"
    snapshots = hub / f"models--Systran--faster-whisper-{size}/snapshots"
    folder = next(f.parent for f in snapshots.glob("*/model.bin") if f.stat().st_size > 1000000)
    model = WhisperModel(
        str(folder), device="cpu", compute_type="int8", cpu_threads=5, local_files_only=True
    )
    script = lines()
    results = {}
    for path in paths:
        key = re.search("(prince|duke)-[0-2]-[0-2]", path.stem)[0]
        samples = decode(path)
        start, end = bounds(samples)
        output, _ = model.transcribe(
            decode(path, 16000),
            language="ko",
            beam_size=4,
            temperature=0,
            condition_on_previous_text=False,
            vad_filter=False,
        )
        text = " ".join(seg.text.strip() for seg in output)
        result = {
            "source": script[key]["text"],
            "recognized": text,
            "match": compare(script[key]["text"], text),
            "pitch": pitch(samples),
            "total": round(len(samples) / 24000, 3),
            "start": round(start / 24000, 3),
            "speech": round((end - start) / 24000, 3),
            "tail": round((len(samples) - end) / 24000, 3),
        }
        results[path.name] = result
        print(
            f"{path.name} {result['speech']:.2f}s F0 {result['pitch']} match {result['match']:.3f} {text}",
            flush=True,
        )
        (WORK / report).write_text(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("paths", type=Path, nargs="*")
    parser.add_argument("--size", default="medium", choices=["medium", "small", "tiny"])
    parser.add_argument("--report", default="asr.json")
    args = parser.parse_args()
    audit(args.paths or sorted((ROOT / "public/voices").glob("*.mp3")), args.size, args.report)
