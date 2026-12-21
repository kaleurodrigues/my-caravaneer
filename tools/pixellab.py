"""Cliente mínimo da API do PixelLab. O token vem de PIXELLAB_API_TOKEN (nunca no código)."""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

API = "https://api.pixellab.ai/v2"


def _token():
    t = os.environ.get("PIXELLAB_API_TOKEN")
    if not t:  # o ~/.bashrc não é lido em shell não interativo
        m = re.search(r"PIXELLAB_API_TOKEN=[\"']?([^\s\"']+)", open(os.path.expanduser("~/.bashrc")).read())
        t = m.group(1) if m else None
    if not t:
        sys.exit("PIXELLAB_API_TOKEN não encontrado")
    return t


def call(method, path, body=None):
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": "Bearer " + _token(), "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            raw = r.read()
            return json.loads(raw) if raw[:1] in (b"{", b"[") else raw
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path} -> {e.code}: {e.read().decode()[:800]}")


def wait_job(job_id, every=10, limit=1800):
    t0 = time.time()
    while time.time() - t0 < limit:
        j = call("GET", f"/background-jobs/{job_id}")
        if j["status"] in ("completed", "failed"):
            return j
        time.sleep(every)
    raise TimeoutError(job_id)


def download(url, dest):
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (asset-download)"})
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
        f.write(r.read())


def download_auth(path, dest):
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    req = urllib.request.Request(API + path, headers={"Authorization": "Bearer " + _token()})
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
        f.write(r.read())


if __name__ == "__main__":
    m, p = sys.argv[1], sys.argv[2]
    b = json.loads(sys.argv[3]) if len(sys.argv) > 3 else None
    print(json.dumps(call(m, p, b), indent=1, ensure_ascii=False)[:8000])
