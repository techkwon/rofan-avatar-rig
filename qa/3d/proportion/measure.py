"""Measure registered side silhouettes. Never write or transform a source image.

Reference points are hand marked on the two turnarounds, in a 551 px wide
view of the 340 x 355 crop with origin (1290, 235) in each original.
Only the visible, unoccluded contour is scored. A point inside hair is
excluded. Compare in units of 100 per nose-tip to chin vertical span.
"""
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image

root = Path(__file__).parent
# Sorted by height, including the turning points of the naris and lips.
profiles = {
    "prince": ((31, 268, 527), {
        "bridge": [(106,153), (92,177), (81,196), (68,216), (54,236), (40,253), (33,262)],
        "base": [(35,278), (46,288), (64,296), (82,304), (90,312), (92,322), (91,333)],
        "upper": [(87,342), (85,348), (90,356), (97,362), (109,367)],
        "lower": [(105,375), (103,385), (104,396), (109,402), (117,410)],
        "chin": [(120,422), (119,438), (116,457), (113,474), (113,488), (116,501), (123,513), (134,521)]
    }),
    "duke": ((32, 292, 545), {
        "bridge": [(109,170), (98,190), (86,212), (72,234), (56,258), (41,277), (34,286)],
        "base": [(36,302), (49,312), (68,319), (84,325), (90,333), (92,343), (91,355)],
        "upper": [(88,363), (85,369), (89,376), (95,384), (107,390)],
        "lower": [(107,397), (103,407), (104,418), (108,423), (117,428)],
        "chin": [(125,439), (126,454), (123,474), (119,494), (118,508), (122,523), (130,534), (141,541)]
    })
}


def measure(image, role, row, verbose=False):
    (nx, ny, chin), groups = profiles[role]
    cut = image[row * 510:(row+1)*510, -540:, :3]
    # Include the deep red of the lip seam even if it is as dark as the
    # background. The leftmost column has the unoccluded vertical gradient.
    mask = np.max(np.abs(cut-cut[:, :1, :]), axis=2) >= 27
    x = mask.argmax(1)
    tip = min(x[250:296])
    y = np.where(x[250:296] == tip)[0].mean()+250
    floor = np.where(mask[367:440, :179])[0].max()+367
    span = floor-y
    assert 120 < span < 145, (role, tip, y, floor)
    out = {}
    for name, pairs in groups.items():
        u, v = np.array(pairs).T
        expect = (u-nx)/(chin-ny)
        idx = (v-ny)/(chin-ny)*span + y
        actual = (np.interp(idx, np.arange(len(x)), x)-tip)/span
        delta = (actual-expect)*100
        if verbose:
            print(name, ' '.join(f"{d:+.1f}" for d in delta))
        out[name] = list(delta)
    return {k: round(float(np.mean(np.abs(d))), 2) for k,d in
            {**out, "all": sum(out.values(), [])}.items()}


def compare_plates():
    """Use the same 90 degree frames as the interactive comparison page."""
    result = {
        "method": "Mean absolute horizontal contour difference in units of 100 per nose-tip to chin height",
        "reference": "Manually marked visible profile. Hair, forehead and neck excluded.",
        "points": {name: len(pairs) for name, pairs in profiles["prince"][1].items()},
    }
    for actor in profiles:
        result[actor] = {}
        for version in ("before", "after"):
            filename = root.parent / "mandible" / f"{actor}-{version}.png"
            with Image.open(filename) as plate:
                assert plate.size == (4*540, 4*510), plate.size
                profile = np.asarray(plate)[3*510:, :540].astype(int)
            result[actor][version] = measure(profile, actor, 0)
    return result


def run(filename):
    data = np.asarray(Image.open(filename), int)
    print(filename.stem)
    for i, actor in enumerate(profiles):
        scores = measure(data, actor, i, '-v' in sys.argv)
        print(actor, scores)


if __name__ == '__main__':
    if '--plates' in sys.argv:
        print(json.dumps(compare_plates(), indent=2))
        sys.exit(0)
    for key in (arg for arg in sys.argv[1:] if arg != '-v'):
        run(root / (key + '-pose.png'))
