"""Real Chromium two-peer code pairing, using synthetic camera frames only."""
import json
import threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/index.html"
def snapshot(page):
    return {key: page.locator("#"+key).inner_text() for key in ("pairStatus", "pairDiagnostic", "viewerLink", "captureLink")}
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    viewer = browser.new_context(permissions=["camera"], viewport={"width":412,"height":915}).new_page()
    capture = browser.new_context(permissions=["camera"], viewport={"width":412,"height":915}).new_page()
    try:
        for page in (viewer,capture): page.goto(url)
        viewer.locator("#makeCode").click()
        viewer.wait_for_function("document.querySelector('#shortCode').textContent.length === 4",timeout=30000)
        code = viewer.locator("#shortCode").inner_text()
        capture.locator("#shortCodeInput").fill(code)
        capture.locator("#joinCode").click()
        viewer.wait_for_function("window.hybridPeer.connected === true",timeout=65000)
        capture.wait_for_function("window.hybridPeer.connected === true",timeout=65000)
        print("Real browser direct code pairing established",json.dumps({"viewer":snapshot(viewer),"capture":snapshot(capture)}),flush=True)
        assert viewer.evaluate("window.hybridPeer.transport") == 'native-video'
        assert capture.evaluate("window.hybridPeer.transport") == 'native-video'
        viewer.wait_for_function("document.querySelector('#viewerLink').textContent.includes('CAMERA RECEIVING')",timeout=20000)
        capture.wait_for_function("document.querySelector('#captureLink').textContent.includes('viewer received')",timeout=20000)
        assert viewer.evaluate("window.hybridPeer.mediaStats().then(s=>s.video&&s.frames>0)")
        assert viewer.locator("#receivedPreview").is_visible()
        assert viewer.evaluate("document.querySelector('#receivedPreview').getContext('2d').getImageData(20,20,20,20).data.some((x,i)=>i%4!==3&&x>0)")
        viewer.locator("#testRecord").click()
        viewer.wait_for_function("window.hybridSmear.received===40",timeout=25000)
        assert viewer.evaluate("window.hybridSmear.slices") == 40
        capture.locator("#cameraOff").click()
        viewer.wait_for_function("document.querySelector('#viewerLink').textContent.includes('camera off')")
        assert viewer.locator("#receivedPreview").is_hidden()
        print("PASS: real Chromium four-character native video WebRTC, inbound video frames decoded, frame confirmation, 40 motion slices, camera stop. Synthetic camera; physical phones and AR untested.")
    except Exception:
        print("PAIRING DIAGNOSTICS",json.dumps({"viewer":snapshot(viewer),"capture":snapshot(capture)}),flush=True)
        raise
    finally:
        browser.close()
        server.shutdown()
