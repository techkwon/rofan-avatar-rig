"""Offline Korean voice design and dialogue generation for the 3D edition."""

import argparse
import gc
import json
import os
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "qa/3d/voice-work"
WORK.mkdir(parents=True, exist_ok=True)
os.environ.update(
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
    TRANSFORMERS_OFFLINE="1",
    DO_NOT_TRACK="1",
    TOKENIZERS_PARALLELISM="false",
    NUMBA_CACHE_DIR=str(WORK / "numba"),
    MPLCONFIGDIR=str(WORK / "mpl"),
)

PROMPTS = {
    "prince": (
        "A native Korean young adult man, age 27, standard Seoul Korean. Warm, smooth, "
        "clear, refined light baritone with a gentle smile in his voice. He is an elegant "
        "crown prince speaking to his beloved at close range. Intimate, beautifully articulated "
        "Korean drama dialogue, natural conversational pace. Clean dry studio recording."
    ),
    "duke": (
        "A native Korean man, age 35, standard Seoul Korean. Deep masculine bass-baritone "
        "with a dark, velvety chest resonance, low and calm. An aloof grand duke speaks "
        "to one woman with quiet authority, restraining his feelings. Natural dramatic "
        "Korean dialogue with crisp consonants. Close, dry studio recording."
    ),
}
REFERENCE = {"prince": 816, "duke": 1429}
READINGS = {
    "prince-0-0": "제 첫 춤을, 받아 주시겠습니까?",
    "prince-0-2": "그럼, 오늘은 제가 그대의 예법을 배우죠.",
    "duke-0-0": "일 년만, 북부의 대공비가 되어 주시오.",
    "duke-1-1": "질투냐고? … 그래, 질투다.",
}
# Separate the two vowels at the weak Korean intervocalic ㅎ in "파혼장".
# This is a performance direction only. The displayed script is unchanged.
ARTICULATION = {("prince-1-0", 927): "폐하, 이 파 혼장에는 제 인장이 없습니다."}


def lines():
    source = "import {scenes} from './public/choreography.js';console.log(JSON.stringify(scenes))"
    scenes = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", source], cwd=ROOT))
    return {
        f"{role}-{s}-{i}": {"text": line["text"], "duration": line["duration"]}
        for role, script in scenes.items()
        for s, scene in enumerate(script)
        for i, line in enumerate(scene["lines"])
    }


def model_path(variant):
    hub = Path.home() / ".cache/huggingface/hub"
    folder = hub / f"models--mlx-community--Qwen3-TTS-12Hz-1.7B-{variant}-bf16"
    return next(
        path.parent
        for path in (folder / "snapshots").glob("*/model.safetensors")
        if path.stat().st_size > 3_000_000_000
    )


def run(mode, seeds, selected):
    import mlx.core as mx
    import numpy as np
    import soundfile as sf
    from mlx_audio.tts.utils import load_model

    script = lines()
    design = mode == "design"
    path = model_path("VoiceDesign" if design else "Base")
    print(f"Loading {path}", flush=True)
    model = load_model(path)
    for seed in seeds:
        for key, line in script.items():
            role = key.split("-")[0]
            if selected and key not in selected:
                continue
            if design and not selected and not key.endswith("-0-0"):
                continue
            target = WORK / f"{mode}-{key}-{seed}.wav"
            if target.exists():
                continue
            if design:
                controls = {"instruct": PROMPTS[role]}
            else:
                reference = WORK / f"design-{role}-0-0-{REFERENCE[role]}.wav"
                sound, rate = sf.read(reference, dtype="float32")
                assert rate == model.sample_rate
                voiced = np.flatnonzero(abs(sound) > 0.002)
                sound = sound[max(0, voiced[0] - rate // 15) : voiced[-1] + rate // 8]
                controls = {"ref_audio": mx.array(sound), "ref_text": script[f"{role}-0-0"]["text"]}
            mx.random.seed(seed)
            start = time.monotonic()
            text = (
                line["text"] if design else ARTICULATION.get((key, seed), READINGS.get(key, line["text"]))
            )
            results = list(
                model.generate(
                    text,
                    lang_code="korean",
                    **controls,
                    temperature=0.77,
                    top_p=0.93,
                    top_k=42,
                    repetition_penalty=1.05,
                    max_tokens=100,
                )
            )
            audio = np.concatenate(
                [np.array(result.audio, dtype=np.float32).reshape(-1) for result in results]
            )
            rate = results[0].sample_rate
            sf.write(target, audio, rate, subtype="FLOAT")
            print(
                f"{target.name} {len(audio) / rate:.2f}s peak {abs(audio).max():.3f}"
                f" rendered in {time.monotonic() - start:.1f}s",
                flush=True,
            )
            del results
            gc.collect()
            mx.clear_cache()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["design", "voice"])
    parser.add_argument("--seeds", type=int, nargs="+", required=True)
    parser.add_argument("--lines", nargs="+")
    args = parser.parse_args()
    run(args.mode, args.seeds, args.lines)
