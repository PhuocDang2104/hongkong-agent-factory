"""Read-only screenshot comparison. Changes include text, user controls and scene animation."""

from pathlib import Path

from PIL import Image, ImageChops, ImageStat


def compare():
    before = Path("/baseline")
    after = Path("/screens")
    changed = []
    for path in sorted(before.glob("*.png")):
        with Image.open(path) as a, Image.open(after / path.name) as b:
            if a.size != b.size:
                raise ValueError(path.name + " has a different viewport")
            diff = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
            mae = sum(ImageStat.Stat(diff).mean) / 3
            print(path.name, "mean absolute difference", round(mae, 3), "/255")
            if diff.getbbox():
                changed.append(path.name)
    if not list(before.glob("*.png")):
        raise ValueError("Missing baseline")
    print("Changed views", len(changed), "of", len(list(before.glob("*.png"))))


if __name__ == "__main__":
    compare()
