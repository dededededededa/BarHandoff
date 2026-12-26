"""Open a single AI DAW session together with its local Codex panel."""
from pathlib import Path
import ctypes
import json
import os
import shutil
import subprocess
import time
import urllib.request

ROOT = Path(__file__).resolve().parent
APP = Path(os.environ['LOCALAPPDATA']) / 'AI DAW' / 'ai-daw.exe'
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))
HIDDEN = subprocess.CREATE_NO_WINDOW


def ping(port, path):
    try:
        with HTTP.open(f'http://127.0.0.1:{port}/{path}', timeout=1.6) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def find_codex():
    cli = shutil.which('codex.exe')
    if cli and Path(cli).is_file():
        return cli
    # Resolve the current app package on every launch, including after app upgrades.
    ps = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
    command = "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation"
    result = subprocess.run([str(ps), '-NonInteractive', '-NoProfile', '-Command', command],
                            capture_output=True, timeout=15, creationflags=HIDDEN, check=True)
    location = result.stdout.decode('mbcs').strip()
    if location:
        cli = Path(location) / 'app/resources/codex.exe'
        if cli.is_file():
            return str(cli)
    raise RuntimeError('找不到 Codex，请检查 Codex 桌面版是否已安装。')


def start():
    status = ping(50796, 'ping')
    if not status:
        node = shutil.which('node.exe') or str(Path(os.environ['ProgramFiles']) / 'nodejs/node.exe')
        env = dict(os.environ, CODEX_BIN=find_codex())
        worker = subprocess.Popen([node, str(ROOT / 'bridge.cjs')], cwd=ROOT, env=env,
                                  stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                  stderr=subprocess.DEVNULL, creationflags=HIDDEN)
        for _ in range(30):
            status = ping(50796, 'ping')
            if status or worker.poll() is not None:
                break
            time.sleep(.15)
    if not status or status.get('app') != 'codex-for-ai-daw/1':
        raise RuntimeError('本机编曲助手未启动。请检查 50796 端口及 Node.js。')
    if ping(28430, 'health') is None:
        if not APP.is_file():
            raise RuntimeError('找不到 AI DAW 客户端。')
        subprocess.Popen([str(APP)], cwd=APP.parent)


if __name__ == '__main__':
    try:
        start()
    except Exception as error:
        if __import__('sys').stderr is None:
            ctypes.windll.user32.MessageBoxW(0, str(error), 'AI DAW + Codex', 16)
        raise
