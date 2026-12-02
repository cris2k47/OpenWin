#!/usr/bin/env python3
"""Update the 7-Zip installer that OpenWin installs.

The repository keeps only its version, URL, SHA-256 and size, in 7-Zip.json,
and the website's build downloads it from there and checks it.

Checks for a new 7-Zip release on its official GitHub repository, downloads
the 64-bit installer, verifies it against the SHA-256 digest GitHub publishes
for the file, and updates 7-Zip.json.
"""

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

RELEASES_URL = "https://api.github.com/repos/ip7z/7zip/releases"

REPO_ROOT = Path(__file__).resolve().parents[2]
PIN = Path("$OEM$", "$$", "Setup", "Files", "7-Zip.json")

TAG_PATTERN = re.compile(r"(\d+)\.(\d\d)")


def open_url(request):
    url = getattr(request, "full_url", request)
    for attempt in range(4):
        try:
            return urllib.request.urlopen(request, timeout=60)
        except OSError as e:
            if attempt == 3:
                raise
            delay = 2 ** (attempt + 1)
            print(f"  {url}: {e}, retrying in {delay}s", file=sys.stderr)
            time.sleep(delay)


def fetch_release(tag):
    url = f"{RELEASES_URL}/tags/{tag}" if tag else f"{RELEASES_URL}/latest"
    request = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json"})
    if token := os.environ.get("GITHUB_TOKEN"):
        # Unredirected, so the token is never sent to another host.
        request.add_unredirected_header("Authorization", f"Bearer {token}")
    with open_url(request) as response:
        return json.loads(response.read())


def parse_version(version):
    match = TAG_PATTERN.fullmatch(version)
    if not match:
        raise RuntimeError(f"Unexpected 7-Zip version: {version!r}")
    return int(match.group(1)), int(match.group(2))


def write_outputs(**outputs):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a") as f:
            for key, value in outputs.items():
                f.write(f"{key}={value}\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="7-Zip release to pin, e.g. 26.04 (default: latest release)")
    parser.add_argument("--root", type=Path, default=REPO_ROOT, help="repository root")
    args = parser.parse_args()

    pin_path = args.root / PIN
    pin = json.loads(pin_path.read_text()) if pin_path.exists() else None
    old_version = pin["version"] if pin else None

    release = fetch_release(args.tag)
    version = release["tag_name"]
    major, minor = parse_version(version)
    if old_version and (major, minor) <= parse_version(old_version):
        print(f"7-Zip {old_version} is up to date (latest release: {version}).")
        write_outputs(updated="false", version=old_version)
        return

    print(f"Updating 7-Zip {old_version} -> {version}")

    # 7-Zip 26.04 is 7z2604-x64.exe.
    setup_name = f"7z{major}{minor:02d}-x64.exe"
    asset = next((a for a in release["assets"] if a["name"] == setup_name), None)
    if not asset:
        raise RuntimeError(f"{setup_name} not found in 7-Zip {version} release")
    digest = asset.get("digest") or ""
    if not digest.startswith("sha256:"):
        raise RuntimeError(f"No SHA-256 digest published for {setup_name}")
    sha256 = digest.removeprefix("sha256:")

    url = asset["browser_download_url"]
    print(f"Downloading {url}")
    with open_url(url) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        raise RuntimeError(f"SHA-256 mismatch for {url}")

    pin = {"version": version, "url": url, "sha256": sha256, "size": len(data)}
    pin_path.parent.mkdir(parents=True, exist_ok=True)
    pin_path.write_text(json.dumps(pin, indent=2) + "\n")

    print(f"Updated 7-Zip to {version}")
    write_outputs(updated="true", version=version)


if __name__ == "__main__":
    main()
