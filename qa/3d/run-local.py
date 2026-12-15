"""Local preview of the web stage and the optional rigging tests."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import argparse
from functools import partial
import os
from pathlib import Path
from urllib.parse import urlsplit

class Server(ThreadingHTTPServer):
    request_queue_size = 128

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def translate_path(self,path):
        # Serve the optional review pages from the release build. Use only
        # prebuilt direct children, never a path provided by the client.
        parts=urlsplit(path).path.strip('/').split('/')
        if parts[:1]==['public']:
            parts=parts[1:]
        if parts and parts[0] in ('structure','compare'):
            page=Path(__file__).resolve().parents[2]/'release'/parts[0]
            if len(parts)==1 and (page/'index.html').is_file():
                return str(page)
            if len(parts)==2 and parts[1] in {f.name for f in page.glob('*') if f.is_file()}:
                return str(page/parts[1])
        return super().translate_path(path)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8471)
    parser.add_argument('--qa',action='store_true')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    os.chdir(root if args.qa else root / "public")
    with Server(("127.0.0.1", args.port), Handler) as server:
        print(f'http://127.0.0.1:{args.port}/'+('public/' if args.qa else ''),flush=True)
        server.serve_forever()

if __name__ == "__main__":
    main()
