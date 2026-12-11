#!/usr/bin/env python3
"""
VelvetMotion AI — Local Home Server & RAM/GPU Supplement Engine
===============================================================
Run on your own Windows / macOS / Linux PC:
    python3 velvetmotion_home_engine.py

Default: binds only to 127.0.0.1:8787, connects to locally running
KoboldCpp, Ollama, and ComfyUI, and optionally serves the bundled static UI.
No public tunnel is started. There is no remote authentication system; do not
put this service on the public internet.

"""

import http.server
import json
import os
import random
import re
import socketserver
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PORT = int(os.environ.get("VELVET_ENGINE_PORT", "8787"))
STATIC_DIR = Path(os.environ.get("VELVET_STATIC_DIR", "out")).resolve()
CF_IMAGE_WORKER = os.environ.get(
    "VELVET_CF_IMAGE_WORKER", "https://velvetmotion-image.hampusi97.workers.dev"
).rstrip("/")
ALLOW_CLOUD_FALLBACK = os.environ.get("VELVET_ALLOW_CLOUD_FALLBACK", "0") == "1"

KOBOLD_URL = os.environ.get("KOBOLD_URL", "http://127.0.0.1:5001")
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
COMFY_URL = os.environ.get("COMFY_URL", "http://127.0.0.1:8188")

# Only explicitly allowed first-party UIs may read responses via browser CORS.
ALLOWED_ORIGINS = {
    "https://velvetmotion-ai.hampusi97.workers.dev",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8787",
    "http://127.0.0.1:8787",
    "tauri://localhost",
    "http://tauri.localhost",
}
MAX_JSON_BYTES = 128 * 1024

ANTI_SLOP_BAN_PHRASES = [
    "shivers down my spine",
    "shiver down my spine",
    "a testament to",
    "couldn't help but",
    "eyes widened",
    "a mixture of",
    "tapestry of",
    "symphony of",
    "unspoken promise",
    "as an ai",
    "how can i assist you",
    "how can i help you today",
]

DAVIDAU_SAMPLER_PRESETS = {
    "roleplay-balanced": {
        "standard": {"temperature": 0.82, "top_p": 0.95, "max_tokens": 260, "presence_penalty": 0.0, "frequency_penalty": 0.0},
        "localExtended": {"min_p": 0.05, "top_k": 40, "repeat_penalty": 1.08, "repeat_last_n": 64},
    },
    "creative-dry-class3": {
        "standard": {"temperature": 0.95, "top_p": 0.95, "max_tokens": 280, "presence_penalty": 0.1, "frequency_penalty": 0.25},
        "localExtended": {
            "min_p": 0.05, "top_k": 60, "repeat_penalty": 1.1, "repeat_last_n": 64,
            "dry_multiplier": 0.8, "dry_allowed_length": 2, "dry_base": 1.0,
            "smoothing_factor": 1.5, "smoothing_curve": 1.0,
        },
    },
    "ultra-prose-class4": {
        "standard": {"temperature": 1.25, "top_p": 0.95, "max_tokens": 300, "presence_penalty": 0.2, "frequency_penalty": 0.5},
        "localExtended": {
            "min_p": 0.05, "top_k": 80, "repeat_penalty": 1.12, "repeat_last_n": 64,
            "dry_multiplier": 1.0, "dry_allowed_length": 2, "dry_base": 1.5,
            "smoothing_factor": 3.5, "smoothing_curve": 1.75,
            "dynatemp_range": 0.5, "dynatemp_exponent": 1.0,
        },
    },
}


def build_home_sampler_payload(provider, body):
    preset_id = body.get("samplerPreset") or "roleplay-balanced"
    preset = DAVIDAU_SAMPLER_PRESETS.get(preset_id, DAVIDAU_SAMPLER_PRESETS["roleplay-balanced"])
    std = dict(preset["standard"])
    ext = dict(preset["localExtended"])
    for key in std:
        if key in body and body[key] is not None:
            std[key] = body[key]
    for key in ext:
        if key in body and body[key] is not None:
            ext[key] = body[key]
    if provider == "koboldcpp":
        out = {**std, **ext}
        if body.get("enableAntiSlop", True):
            out["banned_tokens"] = body.get("banned_tokens") or ANTI_SLOP_BAN_PHRASES
        return out
    return {
        **std,
        "options": {
            "temperature": std["temperature"],
            "top_p": std["top_p"],
            "min_p": ext["min_p"],
            "top_k": ext["top_k"],
            "repeat_penalty": ext["repeat_penalty"],
            "repeat_last_n": ext["repeat_last_n"],
            "num_predict": std["max_tokens"],
        },
    }


def get_ram_gb():
    """Returns (total_gb, available_gb) using stdlib only (no pip installs required)."""
    try:
        if sys.platform.startswith("linux"):
            mem = {}
            with open("/proc/meminfo", "r", encoding="utf-8") as f:
                for line in f:
                    k, v = line.split(":", 1)
                    mem[k.strip()] = int(v.strip().split()[0])
            return round(mem.get("MemTotal", 0) / 1048576, 1), round(mem.get("MemAvailable", 0) / 1048576, 1)
        if sys.platform == "darwin":
            out = subprocess.check_output(["sysctl", "-n", "hw.memsize"]).decode().strip()
            total = round(int(out) / (1024**3), 1)
            return total, round(total * 0.5, 1)
        if sys.platform == "win32":
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat))
            return round(stat.ullTotalPhys / (1024**3), 1), round(stat.ullAvailPhys / (1024**3), 1)
    except Exception:
        pass
    return 16.0, 8.0


def probe(url, timeout=0.8):
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return 200 <= r.status < 400
    except Exception:
        return False


_CLOSED_REASONING = re.compile(
    r"<(think(?:ing)?|reasoning|analysis)\b[^>]*>[\s\S]*?</\1>",
    re.IGNORECASE,
)
_UNCLOSED_REASONING = re.compile(
    r"<(think(?:ing)?|reasoning|analysis)\b[^>]*>[\s\S]*$",
    re.IGNORECASE,
)
_ORPHAN_REASONING_CLOSE = re.compile(
    r"^[\s\S]*?</(think(?:ing)?|reasoning|analysis)>",
    re.IGNORECASE,
)
_REASONING_PARTS = {"reasoning", "thinking", "reasoning_content", "reasoning_text"}
_STRONG_REASONING = [
    re.compile(r"\bthe user (?:asked|said|wants|mentioned)\b", re.IGNORECASE),
    re.compile(r"\bavoid generic\b", re.IGNORECASE),
    re.compile(r"\bflip it back\b", re.IGNORECASE),
    re.compile(r"\bperformative side\b", re.IGNORECASE),
    re.compile(r"\bchain of thought\b", re.IGNORECASE),
    re.compile(r"\bkeep (?:it|this) (?:playful|flirty|in character)\b", re.IGNORECASE),
    re.compile(
        r"\bi (?:need|should|must|have) to (?:be|stay|keep) (?:it )?(?:playful|flirty)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(?:my|the) (?:response|reply) (?:should|needs|must|will)\b", re.IGNORECASE),
]
_OKAY_THE_USER = re.compile(r"^(?:okay[,!]?\s+)?the user\b", re.IGNORECASE)
_LET_ME_THINK = re.compile(r"^let me think\b", re.IGNORECASE)
_LET_ME_THINK_PLAN = re.compile(r"\b(?:user|reply|response|flirty|generic|avoid)\b", re.IGNORECASE)
_SPOKEN_MARKER = re.compile(r"[*“”\"]")
_PLANNING_TAIL = re.compile(
    r"\b(?:my personality|the conversation|generic|let me think|flip it back|performative|the user)\b",
    re.IGNORECASE,
)
_SENTENCE = re.compile(r"[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$")


def is_model_reasoning_text(text):
    """Same clear meta-planning cues as the browser chat sanitizer."""
    sample = (text or "").strip()
    if not sample:
        return False
    if _OKAY_THE_USER.search(sample):
        return True
    if _LET_ME_THINK.search(sample) and _LET_ME_THINK_PLAN.search(sample):
        return True
    return any(cue.search(sample) for cue in _STRONG_REASONING)


def _split_sentences(paragraph):
    return _SENTENCE.findall(paragraph) or [paragraph]


def strip_prose_reasoning(text):
    kept = []
    for paragraph in re.split(r"\n+", text or ""):
        trimmed = paragraph.strip()
        if not trimmed:
            continue
        sentences = _split_sentences(trimmed)
        flags = [is_model_reasoning_text(sentence) for sentence in sentences]
        if True not in flags:
            kept.append(trimmed)
            continue
        first = flags.index(True)
        end = len(flags) - 1 - flags[::-1].index(True)
        while (
            end + 1 < len(sentences)
            and _PLANNING_TAIL.search(sentences[end + 1])
            and not _SPOKEN_MARKER.search(sentences[end + 1])
        ):
            end += 1
        spoken = []
        for index, sentence in enumerate(sentences):
            if index < first or index > end:
                spoken.append(sentence)
            elif _SPOKEN_MARKER.search(sentence) and not is_model_reasoning_text(sentence):
                spoken.append(sentence)
        joined = re.sub(r"[ \t]{2,}", " ", "".join(spoken)).strip()
        if joined:
            kept.append(joined)
    return "\n\n".join(kept).strip()


def strip_think(text):
    cleaned = text or ""
    for _ in range(4):
        updated = _CLOSED_REASONING.sub("", cleaned)
        if updated == cleaned:
            break
        cleaned = updated
    cleaned = _UNCLOSED_REASONING.sub("", cleaned)
    cleaned = _ORPHAN_REASONING_CLOSE.sub("", cleaned)
    return strip_prose_reasoning(cleaned).strip()


def visible_message_text(message):
    """Assistant text only. reasoning_content / reasoning parts are not the reply."""
    if not isinstance(message, dict):
        return ""
    content = message.get("content")
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for part in content:
            if isinstance(part, str):
                parts.append(part)
                continue
            if not isinstance(part, dict):
                continue
            kind = str(part.get("type") or "").lower()
            if kind in _REASONING_PARTS:
                continue
            if isinstance(part.get("text"), str):
                parts.append(part["text"])
        return "".join(parts)
    return ""


def post_chat(endpoint, payload, timeout=45):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class VelvetEngineHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        directory = str(STATIC_DIR)  # Missing static bundle returns 404, never serves cwd files.
        super().__init__(*args, directory=directory, **kwargs)

    def request_origin_allowed(self):
        origin = self.headers.get("Origin", "")
        site = self.headers.get("Sec-Fetch-Site", "")
        return (not origin or origin in ALLOWED_ORIGINS) and (
            site != "cross-site" or origin in ALLOWED_ORIGINS
        )

    def end_headers(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_OPTIONS(self):
        if not self.request_origin_allowed():
            self.send_response(403)
        else:
            self.send_response(204)
        self.end_headers()

    def send_json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length < 0 or length > MAX_JSON_BYTES:
            raise ValueError("Body exceeds local request limit")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8") or "{}")

    def do_GET(self):
        if not self.request_origin_allowed():
            self.send_json(403, {"error": "Origin not allowed"})
            return
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            total_ram, avail_ram = get_ram_gb()
            kobold = probe(f"{KOBOLD_URL}/api/v1/model")
            ollama = probe(f"{OLLAMA_URL}/api/tags")
            comfy = probe(f"{COMFY_URL}/system_stats")
            self.send_json(200, {
                "status": "online",
                "engine": "VelvetMotion Home Engine",
                "totalRamGb": total_ram,
                "availableRamGb": avail_ram,
                "cpuCores": os.cpu_count() or 4,
                "engines": {"koboldcpp": kobold, "ollama": ollama, "comfyui": comfy},
                "publicTunnelUrl": None,
                "hostingStaticOut": STATIC_DIR.exists(),
                "cloudFallbackEnabled": ALLOW_CLOUD_FALLBACK,
            })
            return

        if parsed.path in ("/api/image", "/generate"):
            qs = urllib.parse.parse_qs(parsed.query)
            prompt = (qs.get("prompt", [""])[0] or "").strip()
            steps = qs.get("steps", ["8"])[0]
            seed = qs.get("seed", [str(random.randint(1, 9999999))])[0]
            self.handle_image_generation(prompt, steps, seed)
            return

        super().do_GET()

    def do_POST(self):
        if not self.request_origin_allowed():
            self.send_json(403, {"error": "Origin not allowed"})
            return
        parsed = urllib.parse.urlparse(self.path)
        try:
            body = self.read_json_body()
        except Exception:
            self.send_json(400, {"error": "Invalid or oversized JSON body"})
            return

        if parsed.path == "/api/chat":
            self.handle_chat(body)
            return
        if parsed.path in ("/api/image", "/generate"):
            prompt = str(body.get("prompt", "")).strip()
            steps = str(body.get("steps", 8))
            seed = str(body.get("seed", random.randint(1, 9999999)))
            self.handle_image_generation(prompt, steps, seed)
            return
        if parsed.path == "/api/video":
            self.send_json(501, {
                "error": "No video generation workflow installed. Configure a real image-to-video model bridge.",
                "comfyOnline": probe(f"{COMFY_URL}/system_stats"),
            })
            return

        self.send_json(404, {"error": "Unknown API route"})

    def handle_chat(self, body):
        messages = body.get("messages", [])

        targets = []
        if probe(f"{KOBOLD_URL}/api/v1/model"):
            targets.append(("koboldcpp", f"{KOBOLD_URL}/v1/chat/completions", "local-gguf"))
        if probe(f"{OLLAMA_URL}/api/tags"):
            targets.append(("ollama", f"{OLLAMA_URL}/v1/chat/completions", body.get("model") or "llama3.1:8b"))

        for provider, endpoint, model in targets:
            try:
                sampler_fields = build_home_sampler_payload(provider, body)
                payload = {
                    "model": model,
                    "messages": messages,
                    **sampler_fields,
                }
                try:
                    if provider == "ollama":
                        try:
                            data = post_chat(endpoint, {**payload, "think": False})
                        except urllib.error.HTTPError as exc:
                            if exc.code != 400:
                                raise
                            data = post_chat(endpoint, payload)
                    else:
                        data = post_chat(endpoint, payload)
                except Exception as exc:
                    print(f"[VelvetEngine] {provider} chat error: {exc}")
                    continue
                reply = strip_think(visible_message_text(data.get("choices", [{}])[0].get("message")))
                if not reply:
                    continue
                self.send_json(200, {"provider": provider, "reply": reply})
                return
            except Exception as exc:
                print(f"[VelvetEngine] {provider} chat error: {exc}")

        self.send_json(503, {"error": "No local LLM running (start KoboldCpp on :5001 or Ollama on :11434)"})

    def handle_image_generation(self, prompt, steps, seed):
        if not prompt:
            self.send_json(400, {"error": "Missing prompt"})
            return

        # 1. Try local KoboldCpp SD/FLUX endpoint first if active
        if probe(f"{KOBOLD_URL}/sdapi/v1/options"):
            try:
                import base64
                payload = json.dumps({
                    "prompt": prompt,
                    "steps": int(steps) if str(steps).isdigit() else 12,
                    "width": 768,
                    "height": 1024,
                    "seed": int(seed) if str(seed).isdigit() else -1,
                }).encode("utf-8")
                req = urllib.request.Request(
                    f"{KOBOLD_URL}/sdapi/v1/txt2img",
                    data=payload,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=90) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                    img_bytes = base64.b64decode(data["images"][0])
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(img_bytes)))
                    self.end_headers()
                    self.wfile.write(img_bytes)
                    return
            except Exception as exc:
                print(f"[VelvetEngine] Local KoboldCpp image fallback: {exc}")

        # Adult-mode requests must not silently route through the general-use worker.
        if re.search(r"\b(nsfw|nudity|nude|explicit|sexual)\b", prompt, re.IGNORECASE):
            self.send_json(503, {"error": "No compatible local adult image model is online."})
            return

        # Never upload local prompts to the cloud unless explicitly enabled.
        if not ALLOW_CLOUD_FALLBACK:
            self.send_json(503, {
                "error": "No compatible local image model online. Cloud fallback is disabled by default.",
            })
            return

        # 2. Optional general-purpose cloud image fallback.
        try:
            qs = urllib.parse.urlencode({"prompt": prompt[:1500], "steps": steps, "seed": seed})
            url = f"{CF_IMAGE_WORKER}/generate?{qs}"
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=45) as resp:
                img_bytes = resp.read()
                ctype = resp.headers.get("Content-Type", "image/jpeg")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(img_bytes)))
                self.end_headers()
                self.wfile.write(img_bytes)
                return
        except Exception as exc:
            self.send_json(502, {"error": f"Image generation failed: {exc}"})


def main():
    total_ram, avail_ram = get_ram_gb()
    print("=" * 68)
    print("⚡ VELVETMOTION AI — HOME SERVER & LOCAL RAM/GPU SUPPLEMENT ENGINE")
    print("=" * 68)
    print(f"• Local Web & API:  http://127.0.0.1:{PORT}")
    print(f"• System RAM:       {total_ram} GB total ({avail_ram} GB available)")
    print(f"• Static Site Dir:  {STATIC_DIR} ({'FOUND' if STATIC_DIR.exists() else 'API-ONLY MODE'})")
    print(f"• Local Engines:    KoboldCpp={probe(KOBOLD_URL + '/api/v1/model')} | Ollama={probe(OLLAMA_URL + '/api/tags')} | ComfyUI={probe(COMFY_URL + '/system_stats')}")
    print("=" * 68)

    print("• Network:          loopback-only; no public tunnel is started")
    print(f"• Cloud fallback:   {'enabled' if ALLOW_CLOUD_FALLBACK else 'off (private by default)'}")

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), VelvetEngineHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down VelvetMotion Home Engine...")


if __name__ == "__main__":
    main()
