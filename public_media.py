"""Fetch a single public media file for the AI DAW panel. No profiles or site credentials."""
import ipaddress
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

LIMIT = 2 * 1024**3
# The local DNS proxy answers with addresses from the RFC 2544 fake-IP range.
FAKE_IP = ipaddress.ip_network("198.18.0.0/15")


def public_endpoint(event, args):
    # Check actual connect addresses, including redirects and extractor subrequests.
    if event == "socket.connect":
        address = args[1]
        if not isinstance(address, tuple) or address[1] != 443:
            raise PermissionError("HTTPS only")
        ip = ipaddress.ip_address(address[0])
        if (not ip.is_global and ip not in FAKE_IP) or ip.is_multicast or getattr(ip, "ipv4_mapped", None):
            raise PermissionError("public addresses only")
    if event in {"subprocess.Popen", "os.system", "os.startfile"}:
        raise PermissionError("external tools disabled")


def fetch(url, dest):
    os.environ["YTDLP_NO_PLUGINS"] = "1"
    sys.path.insert(0, str(Path(__file__).resolve().parent / "data" / "extractor"))
    import yt_dlp
    from yt_dlp.networking import Request

    def check(value):
        u = urlsplit(value)
        if u.scheme != "https" or not u.hostname or u.username is not None or u.port not in (None, 443):
            raise ValueError("public HTTPS required")

    check(url)
    opts = dict(quiet=True, no_warnings=True, cachedir=False, noplaylist=True,
                playlist_items="1", proxy="", socket_timeout=15, retries=1,
                extractor_retries=1, js_runtimes={}, remote_components=[],
                enable_file_urls=False, geo_bypass=False, ignore_no_formats_error=False,
                format="bestaudio[protocol=https]/best[protocol=https]")
    sys.addaudithook(public_endpoint)
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
        if info and "entries" in info:
            info = next(iter(info["entries"]), None)
        if not info or info.get("is_live") or info.get("has_drm") or info.get("fragments"):
            raise ValueError("no single public file")
        if info.get("availability") in {"premium_only", "subscriber_only", "needs_auth", "private"}:
            raise ValueError("private")
        if (info.get("filesize") or 0) > LIMIT:
            raise OverflowError()
        check(info["url"])
        headers = {k: v for k, v in (info.get("http_headers") or {}).items()
                   if k.lower() in {"accept", "user-agent", "referer", "origin"}}
        with ydl.urlopen(Request(info["url"], headers=headers)) as response:
            check(response.url)
            size = int(response.headers.get("Content-Length", 0))
            if size > LIMIT:
                raise OverflowError()
            if response.status != 200 or "text/html" in response.headers.get("Content-Type", ""):
                raise ValueError("not a media file")
            total = 0
            with dest.open("xb") as out:
                while chunk := response.read(256 * 1024):
                    total += len(chunk)
                    if total > LIMIT:
                        raise OverflowError()
                    out.write(chunk)
            if not total or (size and size != total):
                raise ValueError("incomplete")
        return {"title": str(info.get("title") or urlsplit(url).hostname)[:96], "bytes": total}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        result = fetch(sys.stdin.buffer.read(4096).decode("utf-8").strip(), Path(sys.argv[1]))
    except OverflowError:
        result = {"error": "文件超过 2 GB，请换用短片。"}
    except ImportError:
        result = {"error": "网页解析组件未安装，请检查本机 yt-dlp。"}
    except Exception:
        result = {"error": "未取得公开音频。请检查网络，改用可直接下载的 HTTPS 媒体链接，或拖入本地文件。不支持登录、付费、加密和直播。"}
    print(json.dumps(result, ensure_ascii=False))
