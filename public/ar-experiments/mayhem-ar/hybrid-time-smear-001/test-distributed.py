"""Exercise the production native camera path on two separate GitHub runners.
Synthetic camera only. Use a test-only topic namespace and deterministic test code."""
import argparse, os, shutil, tempfile, threading, time
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("role",choices=["viewer","capture"])
args=parser.parse_args()
root=Path(__file__).resolve().parent
run=os.environ["GITHUB_RUN_ID"]+"-"+os.environ["GITHUB_RUN_ATTEMPT"]
assert all(c.isdigit() or c=="-" for c in run)
with tempfile.TemporaryDirectory() as temp:
    app=Path(temp)
    for name in ("index.html","peer.js","viewer.js","mqtt-5.18.1.min.js"): shutil.copyfile(root/name,app/name)
    peer=(app/"peer.js").read_text()
    # Isolate this public synthetic-camera test from every real room.
    assert "mayhem-hybrid-v17/" in peer
    peer=peer.replace("mayhem-hybrid-v17/","mayhem-hybrid-ci-"+run+"/")
    assert "const makeCode=()=>startShort('viewer',generateCode());" in peer
    peer=peer.replace("const makeCode=()=>startShort('viewer',generateCode());","const makeCode=()=>startShort('viewer','K7M4');")
    (app/"peer.js").write_text(peer)
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=app))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/index.html"
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        page=browser.new_context(permissions=["camera"],viewport={"width":412,"height":915}).new_page()
        page.on("pageerror",lambda e: print("PAGE ERROR",e,flush=True))
        try:
            print("Independent runner:",os.environ.get("RUNNER_NAME"),"role:",args.role,flush=True)
            page.goto(url)
            if args.role=="viewer":
                page.locator("#makeCode").click()
                page.wait_for_function("document.querySelector('#shortCode').textContent==='K7M4'",timeout=30000)
            else:
                page.locator("#shortCodeInput").fill("K7M4")
                page.locator("#joinCode").click()
            page.wait_for_function("window.hybridPeer.connected===true",timeout=180000)
            print("DIRECT CONNECTED",page.locator("#pairStatus").inner_text(),page.locator("#pairDiagnostic").inner_text(),flush=True)
            assert page.evaluate("window.hybridPeer.transport")=="native-video"
            if args.role=="viewer":
                page.wait_for_function("document.querySelector('#viewerLink').textContent.includes('CAMERA RECEIVING')",timeout=30000)
                assert page.evaluate("window.hybridPeer.mediaStats().then(s=>s.video&&s.frames>0)")
                page.locator("#testRecord").click()
                page.wait_for_function("window.hybridSmear.received===40",timeout=30000)
                assert page.evaluate("window.hybridSmear.slices")==40
                print("Separate runner received native video and 40 slices",flush=True)
                page.wait_for_function("document.querySelector('#viewerLink').textContent.includes('camera off')",timeout=30000)
                assert page.locator("#receivedPreview").is_hidden()
            else:
                page.wait_for_function("document.querySelector('#captureLink').textContent.includes('viewer received')",timeout=30000)
                print("Separate runner confirmed decoded frames at viewer",flush=True)
                page.wait_for_function("document.querySelector('#captureStatus').textContent.includes('Capture complete · 40 frames')",timeout=40000)
                page.locator("#cameraOff").click()
                time.sleep(5)
            print("PASS: actual direct native video on separate runner, "+args.role,flush=True)
        except Exception:
            for k in ("pairStatus","pairDiagnostic","captureLink","captureStatus","viewerLink","receiveStatus"):
                print(k,page.locator("#"+k).inner_text(),flush=True)
            raise
        finally:
            browser.close()
            server.shutdown()
