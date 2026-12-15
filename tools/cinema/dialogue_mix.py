"""Mix the local Korean takes into 18 browser cues and the 55-second stem."""

import argparse
import json
import re
import subprocess
import wave

import numpy as np
from dialogue import ROOT, WORK, lines
from dialogue_audit import bounds, decode, pitch
from scipy.signal import resample_poly

RATE = 48000
VOICES = ROOT / "public/voices"
# The original synthetic voice-design take articulates the opening
# "일 년만" more clearly than the second pass conditioned on it.
TAKES = {"duke-0-0": ("design", 1429), "prince-1-0": ("voice", 927)}
FFMPEG = ["ffmpeg", "-hide_banner", "-nostdin", "-nostats", "-y"]
PCM = ["-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0"]


def ffmpeg(source, filters):
    audio = subprocess.check_output(
        FFMPEG + ["-loglevel", "error"] + PCM + ["-af", filters, "-f", "f32le", "-"],
        input=np.asarray(source, "<f4").tobytes(),
    )
    return np.frombuffer(audio, "<f4").copy()


def measure(audio):
    scan = subprocess.run(
        FFMPEG + PCM + ["-af", "loudnorm=I=-17:TP=-2.7:LRA=9:print_format=json", "-f", "null", "-"],
        input=audio.astype("<f4").tobytes(),
        stderr=subprocess.PIPE,
        check=True,
    )
    stats = json.loads(re.search(rb'\{\s*"input_i"[^}]+\}', scan.stderr)[0])
    return float(stats["input_i"]), float(stats["input_tp"])


def prepare(key, path, slot):
    voice = decode(path, 24000)
    f0 = pitch(voice)
    start, end = bounds(voice)
    length = (end - start) / 24000
    # Leave plosives and breaths intact. Use a small, pitch-preserving tempo
    # adjustment for the stage timing. Reject outliers for another take.
    pace = min(1.0, max(0.93, length / (slot - 0.82)))
    pace = max(pace, length / (slot - 0.47))
    if pace > 1.13:
        raise ValueError(f"{key} needs a shorter take ({length:.3f}s of {slot:.3f}s)")
    source = voice[max(0, start - 1800) : end + 3600]
    source = resample_poly(source, 2, 1)
    source *= 0.71 / np.max(np.abs(source))
    filters = ["highpass=f=48:p=2", "equalizer=f=2850:t=q:w=1.1:g=.52"]
    if abs(pace - 1) > 0.002:
        filters.append(f"atempo={pace:.8f}")
    filters.append("acompressor=threshold=.135:ratio=1.75:attack=9:release=147:knee=3")
    source = ffmpeg(source, ",".join(filters))
    first, last = bounds(source, RATE)
    a = max(0, first - int(0.048 * RATE))
    b = min(len(source), last + int(0.105 * RATE))
    trimmed = source[a:b]
    ramp = np.sin(np.linspace(0, np.pi / 2, round(0.004 * RATE))) ** 2
    trimmed[: len(ramp)] *= ramp
    trimmed[-len(ramp) :] *= ramp[::-1]
    head = round(0.15 * RATE) - (first - a)
    tail = round(0.223 * RATE) - (b - last)
    return np.pad(trimmed, (head, tail)), f0


def deliver(key, source, slot, target):
    temp = WORK / (key + ".mp3")
    gain = -17.02 - measure(source)[0]
    ceiling = -2.84 if key == "duke-1-1" else -3.23
    for attempt in range(7):
        audio = ffmpeg(
            source,
            f"volume={gain:.5f}dB,alimiter=limit={10 ** (ceiling / 20):.7f}:"
            "level=false:attack=5:release=90:latency=true",
        )
        subprocess.run(
            FFMPEG
            + ["-loglevel", "error"]
            + PCM
            + [
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "128k",
                "-ar",
                str(RATE),
                "-ac",
                "1",
                "-write_xing",
                "1",
                "-map_metadata",
                "-1",
                str(temp),
            ],
            input=audio.astype("<f4").tobytes(),
            check=True,
        )
        decoded = decode(temp, RATE)
        level, peak = measure(decoded)
        if peak <= -2.35 and abs(level + 17) <= 0.23:
            break
        if peak > -2.35:
            ceiling -= peak + 2.85
        gain += (-17.04 - level) * (1.17 if attempt > 0 else 1)
    if peak > -2.3 or abs(level + 17) > 0.3 or not np.all(np.isfinite(decoded)):
        raise ValueError((key, level, peak))
    start, end = bounds(decoded, RATE)
    stats = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-of",
                "json",
                "-show_entries",
                "stream=duration,bit_rate,channels,sample_rate",
                str(temp),
            ]
        )
    )["streams"][0]
    seconds = float(stats["duration"])
    assert stats["channels"] == 1 and int(stats["bit_rate"]) == 128000
    assert int(stats["sample_rate"]) == RATE and seconds <= slot
    assert 0.115 <= start / RATE <= 0.19 and (len(decoded) - end) / RATE >= 0.15
    temp.replace(target)
    report = {
        "seconds": seconds,
        "slot": slot,
        "start": round(start / RATE, 3),
        "tail": round((len(decoded) - end) / RATE, 3),
        "LUFS": level,
        "dBTP": peak,
    }
    return audio, report


def stem(script):
    # Exactly 2,640,000 frames. Use the uncompressed masters with the same
    # lead-in and release as the web clips. Music is mixed separately.
    output = np.zeros(55 * RATE, dtype=np.float32)
    for role, cursor in [("prince", 13.7), ("duke", 41.2)]:
        for i in range(3):
            key = f"{role}-0-{i}"
            audio = np.load(WORK / f"master-{key}.npy", allow_pickle=False)
            start = round(RATE * cursor)
            assert len(audio) <= round(RATE * script[key]["duration"])
            output[start : start + len(audio)] = audio
            cursor += script[key]["duration"]
    assert np.max(np.abs(output)) < 1
    with wave.open(str(ROOT / "qa/3d/dialogue.wav"), "wb") as writer:
        writer.setparams((1, 2, RATE, len(output), "NONE", "uncompressed"))
        writer.writeframes(np.rint(32767 * output).astype("<i2").tobytes())


def mix(keys, seed, skip_stem):
    script = lines()
    VOICES.mkdir(parents=True, exist_ok=True)
    report = WORK / "levels.json"
    all_stats = json.loads(report.read_text()) if report.exists() else {}
    for key in keys or script:
        line = script[key]
        mode, choice = TAKES.get(key, ("voice", seed))
        path = WORK / f"{mode}-{key}-{choice}.wav"
        source, f0 = prepare(key, path, line["duration"])
        master, stats = deliver(key, source, line["duration"], VOICES / (key + ".mp3"))
        np.save(WORK / f"master-{key}.npy", master)
        all_stats[key] = {"text": line["text"], "take": path.name, "pitchHz": f0, **stats}
        print(key, f0, stats, flush=True)
        report.write_text(json.dumps(all_stats, indent=2, ensure_ascii=False))
    if not skip_stem:
        stem(script)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--lines", nargs="+")
    parser.add_argument("--seed", type=int, default=1204)
    parser.add_argument("--skip-stem", action="store_true")
    args = parser.parse_args()
    mix(args.lines, args.seed, args.skip_stem)
