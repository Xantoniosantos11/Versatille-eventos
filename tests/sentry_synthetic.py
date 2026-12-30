#!/usr/bin/env python3
"""Teste sintético do Sentry (Eventos) — SÓ harness/local, nunca em produção.
Sobe servidor estático local, injeta DSN fake em sentry-config.js, abre
?sentry-test=1, intercepta o envelope que o SDK tentaria enviar e prova que
o beforeSend filtrou a PII fictícia (nome/telefone/endereço/e-mail/senha).
Uso: python3 tests/sentry_synthetic.py  (não publica nada, restaura config)"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 4195
BASE = f"http://localhost:{PORT}"
CFG = os.path.join(ROOT, "sentry-config.js")
FAKE_DSN = "https://00000000000000000000000000000000@o0.ingest.sentry.io/0"

open(CFG, "w").write(f'window.__VE_SENTRY_DSN__ = "{FAKE_DSN}";\n')

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

os.chdir(ROOT)
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

checks = []
def check(name, ok):
    checks.append(ok)
    print(("PASS " if ok else "FAIL ") + name)

try:
    envelopes = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        def on_route(route):
            try: envelopes.append(route.request.post_data or "")
            except Exception: pass
            route.fulfill(status=200, content_type="application/json", body="{}")
        page.route("**ingest.sentry.io**", on_route)
        page.route("**ingest.us.sentry.io**", on_route)
        page.goto(BASE + "/?sentry-test=1", wait_until="networkidle")
        try:
            page.evaluate("async () => { if (window.Sentry && window.Sentry.flush) await window.Sentry.flush(8000); }")
        except Exception:
            pass
        page.wait_for_timeout(2500)
        browser.close()
    joined = "\n".join(envelopes)
    check("envelope interceptado (>=1 envio tentado)", len(envelopes) >= 1)
    check("sem nome ficticio", "TESTE Garcom Ficticio" not in joined)
    check("sem telefone ficticio", "11999999999" not in joined)
    check("sem endereco ficticio", "Rua Teste" not in joined)
    check("sem e-mail ficticio", "teste@exemplo.com" not in joined)
    check("sem senha ficticia", "teste-nao-real" not in joined)
    check("marcador do erro sintetico presente", "VE-SYNTHETIC-TEST" in joined)
    check("tag step=synthetic-test presente", "synthetic-test" in joined)
finally:
    httpd.shutdown()
    open(CFG, "w").write("window.__VE_SENTRY_DSN__ = '';\n")

passed = sum(checks)
print(f"\nsentry-synthetic (eventos): {passed}/{len(checks)} PASS")
sys.exit(0 if passed == len(checks) else 1)
