"""Tiny CLI client for the Blender MCP socket (default 127.0.0.1:9876).

Usage:
    python3 bl_mcp.py exec <script.py> [timeout_sec]
    python3 bl_mcp.py raw '<json command>'
"""
import socket
import json
import sys


def ask(cmd, timeout=300):
    s = socket.create_connection(("127.0.0.1", 9876), timeout=5)
    s.settimeout(timeout)
    s.sendall(json.dumps(cmd).encode("utf-8"))
    buf = b""
    while True:
        try:
            data = s.recv(65536)
        except socket.timeout:
            s.close()
            raise TimeoutError("blender MCP timeout")
        if not data:
            break
        buf += data
        try:
            out = json.loads(buf.decode("utf-8"))
            s.close()
            return out
        except Exception:
            continue
    s.close()
    raise RuntimeError("no response: " + buf.decode("utf-8", "replace")[:500])


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "exec":
        path = sys.argv[2]
        timeout = float(sys.argv[3]) if len(sys.argv) > 3 else 300
        code = "exec(compile(open(%r, 'r').read(), %r, 'exec'))" % (path, path)
        res = ask({"type": "execute_code", "params": {"code": code}}, timeout=timeout)
    elif mode == "raw":
        res = ask(json.loads(sys.argv[2]), timeout=300)
    else:
        raise SystemExit("unknown mode")
    print(json.dumps(res, ensure_ascii=False))
