"""Gera casas das localidades no PixelLab (generate-image-v2, 16 imagens de 64x64 por geração).

Uso: python3 tools/15_casas_pixellab.py <facção> [semente]
As miniaturas atuais vão como referência de ângulo e tamanho. Saída em
assets/localidades/casas/<facção>/<n>.png; a escolha das que entram no jogo é feita à parte.
Custa créditos: só rodar com o ok de kaleu, um job por vez.
"""
import base64
import io
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call, wait_job  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

LOOKS = {
    "nomades": (
        "Small desert nomad dwelling, a single building per image. Varied set: square mud-brick houses with patched "
        "sun-bleached canvas pyramid roofs and red-and-cream striped awnings, round canvas yurts with red woven trim, "
        "low tents with wooden poles and ropes. Weathered adobe walls, visible canvas seams and patches, wooden beams, "
        "small dark doorway on the front-left side, tiny details such as rugs, clay pots, baskets and hanging cloth."
    ),
}
STYLE = (
    " Isometric 2:1 view, same camera angle as the reference, light from the upper left, crisp detailed pixel art with rich "
    "texture and strong light and shadow, dark brown outline, warm sand, cream, brick red and brown palette, "
    "post-apocalyptic desert game. Isolated building, no ground, no cast shadow, no people, no text."
)


def b64(img):
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode()}


def reference(f, i):
    img = Image.open(os.path.join(ROOT, "assets", "localidades", "casas", "referencia", f"{f}-casa-{i}.png")).convert("RGBA")
    img = img.crop(img.getbbox())
    out = Image.new("RGBA", (64, 64))
    out.paste(img, ((64 - img.width) // 2, 60 - img.height))
    return {
        "image": b64(out),
        "size": {"width": 64, "height": 64},
        "usage_description": "Use only the isometric camera angle, the footprint and the size of this building; draw it with much more detail and texture.",
    }


if __name__ == "__main__":
    f = sys.argv[1]
    out = os.path.join(ROOT, "assets", "localidades", "casas", f)
    os.makedirs(out, exist_ok=True)
    before = call("GET", "/balance")["subscription"]["generations"]
    job = call("POST", "/generate-image-v2", {
        "description": LOOKS[f] + STYLE,
        "image_size": {"width": 64, "height": 64},
        "no_background": True,
        "reference_images": [reference(f, 0), reference(f, 1)],
        "seed": int(sys.argv[2]) if len(sys.argv) > 2 else 7,
    })
    print("job", job.get("background_job_id"), flush=True)
    done = wait_job(job["background_job_id"], every=8, limit=900)
    images = (done.get("last_response") or {}).get("images") or []
    print(done["status"], len(images), json.dumps(done.get("usage")))
    if not images:
        print(json.dumps(done)[:1500])
    for i, im in enumerate(images):
        raw = base64.b64decode((im.get("base64") or im["image"]["base64"]).split(",")[-1])
        if im.get("type") == "rgba_bytes":
            w = im.get("width", 64)
            Image.frombytes("RGBA", (w, len(raw) // 4 // w), raw).save(os.path.join(out, f"{i}.png"))
        else:
            Image.open(io.BytesIO(raw)).save(os.path.join(out, f"{i}.png"))
    after = call("GET", "/balance")["subscription"]["generations"]
    print("gasto", before - after, "saldo", after)
