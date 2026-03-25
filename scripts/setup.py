from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
BUILD_INDEX = REPO_ROOT / 'build' / 'index.js'
BOOTSTRAP_DOCS = REPO_ROOT / 'scripts' / 'bootstrap-docs.mjs'
GODOT_RELEASES_URL = 'https://api.github.com/repos/godotengine/godot/releases/latest'


def run_command(command: list[str]) -> None:
    result = subprocess.run(command, cwd=REPO_ROOT)
    if result.returncode != 0:
        raise SystemExit(result.returncode)


def detect_npm_command() -> str:
    if sys.platform.startswith('win'):
        return 'npm.cmd'
    return 'npm'


def detect_curl_command() -> str | None:
    for name in ('curl', 'curl.exe'):
        if shutil.which(name):
            return name
    return None


def read_current_version() -> str:
    if not BUILD_INDEX.exists():
        return 'build/index.js not found'

    text = BUILD_INDEX.read_text(encoding='utf-8', errors='replace')
    match = re.search(r"version:\s*['\"]([^'\"]+)['\"]", text)
    if match:
        return match.group(1)
    return 'unable to detect from build/index.js'


def read_latest_godot_tag() -> str:
    curl_command = detect_curl_command()
    if not curl_command:
        return 'unable to query GitHub (curl not found)'

    try:
        result = subprocess.run(
            [curl_command, '-s', GODOT_RELEASES_URL],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
    except OSError:
        return 'unable to query GitHub'

    if result.returncode != 0:
        return 'unable to query GitHub'

    match = re.search(r'"tag_name"\s*:\s*"([^"]+)"', result.stdout)
    if match:
        return match.group(1)
    return 'unable to detect tag_name from GitHub response'


def main() -> None:
    npm_command = detect_npm_command()

    print('Installing dependencies...')
    run_command([npm_command, 'install'])

    print('\nBuilding GodotPal...')
    run_command([npm_command, 'run', 'build'])

    print('\nChecking versions...')
    print(f'Current GodotPal MCP version: {read_current_version()}')
    print(f'Latest Godot release tag: {read_latest_godot_tag()}')

    print('\nPreparing offline Godot docs...')
    run_command(['node', str(BOOTSTRAP_DOCS)])

    print('\nSetup complete.')
    print('For Codex, add the printed [mcp_servers.godotpal] block to your Codex config if it is not already present.')


if __name__ == '__main__':
    main()
