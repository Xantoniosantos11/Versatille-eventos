/* ============================================================================
   SENTRY — Versatille Eventos (front PWA v52) · lote separado, decisões R1–R8
   ----------------------------------------------------------------------------
   • R1: DSN de browser = chave pública de ingestão (nunca token/service_role).
         O valor chega via window.__VE_SENTRY_DSN__, injetado no build/deploy
         (Cloudflare Pages env var VITE_SENTRY_DSN -> scripts/inject-sentry.mjs
         gera sentry-config.js, gitignored). Sem DSN => Sentry desligado, app segue.
   • R2: sendDefaultPii=false + dataCollection mínimo (sem userInfo/cookies/
         headers/corpos/query params por padrão).
   • R3 (restritiva): breadcrumbs automáticos DESLIGADOS por padrão
         (defaultIntegrations:false + só BrowserApiErrors + console-error com
         beforeBreadcrumb que apaga tudo que não seja "error" puro).
   • R4: tags só da allowlist — product, surface=web, rpc, http_status,
         event_id (nunca nome de usuário/evento), release, environment, step.
         Nunca setUser (o app guarda nome/e-mail do garçom — fora do Sentry).
   • R5: create_sale/create-event-seller só capturam exceção/5xx/timeout —
         NUNCA payload (valor de venda, nome de garçom, credenciais).
   • LGPD: beforeSend apaga user/request.data/query/headers sensíveis e filtra
         chaves customer/phone/address/password/token/email/name/full_name/
         username em extra/contexts/breadcrumbs/tags. Sem Replay nesta fase.
   • Guardrails: este arquivo é isolado e aditivo — não altera layout, temas,
         fluxo de login/venda/acerto, impressão nem o service worker além do
         precache do próprio bundle/config.
   ============================================================================ */
(function () {
  'use strict';
  var FILTERED = '[Filtered]';
  var DENY_KEYS = [
    'customer', 'phone', 'telefone', 'address', 'endereco', 'endereço',
    'password', 'senha', 'token', 'access_token', 'refresh_token',
    'email', 'name', 'nome', 'full_name', 'username', 'usuario', 'usuário',
    'whatsapp', 'authorization', 'cookie', 'apikey', 'api_key', 'anonkey'
  ];

  function keyDenied(k) {
    var lk = String(k || '').toLowerCase();
    return DENY_KEYS.some(function (d) { return lk === d || lk.indexOf(d) !== -1; });
  }

  function scrubValue(v, depth) {
    depth = depth || 0;
    if (v == null || depth > 6) return v;
    if (Array.isArray(v)) return v.map(function (x) { return scrubValue(x, depth + 1); });
    if (typeof v === 'object') {
      var out = {};
      Object.keys(v).forEach(function (k) { out[k] = keyDenied(k) ? FILTERED : scrubValue(v[k], depth + 1); });
      return out;
    }
    return v;
  }

  // Texto livre pode ecoar dado do usuário (ex.: console.error com e-mail).
  function scrubText(s) {
    if (typeof s !== 'string') return s;
    return s
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, FILTERED)
      .replace(/\+?55[\s.-]?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/g, FILTERED)
      .replace(/\b\d{10,11}\b/g, FILTERED)
      .replace(/\b\d{3}[\s.-]\d{3}[\s.-]\d{3,4}\b/g, FILTERED)
      .replace(/\(\d{2}\)\s*9?\d{4}-\d{4}/g, FILTERED)
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, FILTERED)
      .replace(/\b(?:Rua|Avenida|Av\.|Rodovia|Travessa|Alameda)\b[^,;\n]{0,60}/gi, FILTERED);
  }

  var ALLOWED_TAGS = { product: 1, surface: 1, rpc: 1, http_status: 1, event_id: 1, release: 1, environment: 1, step: 1 };

  function scrubEvent(event) {
    if (!event || typeof event !== 'object') return event;
    delete event.user; // nunca identidade de usuário (nome/e-mail do garçom)
    if (event.request) {
      delete event.request.data;          // corpo (create_sale etc.)
      delete event.request.query_string;
      if (event.request.headers) {
        Object.keys(event.request.headers).forEach(function (h) {
          if (/^(authorization|cookie|apikey|api-key)$/i.test(h)) event.request.headers[h] = FILTERED;
        });
      }
      if (event.request.url) {
        try { var u = new URL(event.request.url); event.request.url = u.origin + u.pathname; } catch (e) { /* mantém */ }
      }
    }
    if (event.extra) event.extra = scrubValue(event.extra);
    if (event.contexts) event.contexts = scrubValue(event.contexts);
    if (event.tags) {
      Object.keys(event.tags).forEach(function (t) { if (!ALLOWED_TAGS[t]) delete event.tags[t]; });
    }
    if (Array.isArray(event.breadcrumbs)) {
      event.breadcrumbs = event.breadcrumbs.map(function (b) { return scrubValue(b); });
    }
    if (event.message) event.message = scrubText(event.message);
    var stacks = [];
    if (Array.isArray(event.exception && event.exception.values)) stacks.push(event.exception.values);
    if (Array.isArray(event.threads && event.threads.values)) {
      event.threads.values.forEach(function (th) { if (th && th.stacktrace) stacks.push([th]); });
    }
    stacks.forEach(function (vals) {
      vals.forEach(function (ex) {
        if (ex && ex.value) ex.value = scrubText(ex.value);
        if (ex && ex.stacktrace && Array.isArray(ex.stacktrace.frames)) {
          ex.stacktrace.frames.forEach(function (fr) { if (fr && fr.vars) fr.vars = scrubValue(fr.vars); });
        }
      });
    });
    return event;
  }

  function scrubBreadcrumb(breadcrumb) {
    if (!breadcrumb) return null;
    // R3 restritiva: só "error" puro do console passa; todo o resto cai fora.
    if (breadcrumb.category !== 'console' || breadcrumb.level !== 'error') return null;
    return scrubValue(breadcrumb);
  }

  var started = false;
  var currentEventId = null;

  function setEventId(id) {
    currentEventId = id || null;
    try {
      var S = window.Sentry;
      if (S && started && S.setTag) S.setTag('event_id', currentEventId || '');
    } catch (e) { /* acessório */ }
  }

  function captureNamed(name, step, eventId) {
    try {
      if (!started) return;
      var S = window.Sentry;
      if (!S || typeof S.captureException !== 'function') return;
      var err = new Error(String(name || 'eventos_error').slice(0, 120));
      err.name = 'EventosCapture';
      S.withScope(function (scope) {
        scope.setTag('product', 'versatille-eventos');
        scope.setTag('surface', 'web');
        if (step) scope.setTag('step', String(step).slice(0, 40));
        if (eventId || currentEventId) scope.setTag('event_id', String(eventId || currentEventId));
        S.captureException(err);
      });
    } catch (e) { /* acessório */ }
  }

  function measure(name, fn) {
    try {
      var S = window.Sentry;
      if (!started || !S || typeof S.startSpan !== 'function') return fn();
      return S.startSpan({ name: name, op: 'measure' }, function () { return fn(); });
    } catch (e) { return fn(); }
  }

  function init() {
    try {
      var dsn = window.__VE_SENTRY_DSN__ || '';
      if (!dsn) return false;
      var S = window.Sentry;
      if (!S || typeof S.init !== 'function') return false;
      S.init({
        dsn: dsn,
        release: 'versatille-eventos@v52-sentry',
        environment: 'production',
        sendDefaultPii: false,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
          graphQL: { document: false, variables: false },
          genAI: { inputs: false, outputs: false }
        },
        tracesSampleRate: 0.1,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        integrations: [
          ...(S.browserApiErrorsIntegration ? [S.browserApiErrorsIntegration()] : []),
          ...(S.consoleIntegration ? [S.consoleIntegration({ levels: ['error'] })] : [])
        ],
        defaultIntegrations: false,
        beforeBreadcrumb: scrubBreadcrumb,
        beforeSend: function (event) { return scrubEvent(event); },
        initialScope: {
          tags: {
            product: 'versatille-eventos',
            surface: 'web',
            environment: 'production',
            event_id: currentEventId || ''
          }
        }
      });
      started = true;
      return true;
    } catch (e) {
      return false; // nunca deixa o monitoramento derrubar o app
    }
  }

  // Erro sintético de teste (só harness/local, nunca em evento real):
  // ?sentry-test=1 dispara captureException com PII fictícia para provar que
  // o beforeSend filtra antes de enviar (ver tests/sentry_synthetic.py).
  function syntheticTest() {
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.get('sentry-test') !== '1') return;
      var S = window.Sentry;
      if (S && S.captureException) {
        S.withScope(function (scope) {
          scope.setTag('step', 'synthetic-test');
          scope.setExtra('customer', { name: 'TESTE Garcom Ficticio', phone: '11999999999', address: 'Rua Teste, 123' });
          scope.setExtra('password', 'teste-nao-real');
          scope.setExtra('email', 'teste@exemplo.com');
          S.captureException(new Error('VE-SYNTHETIC-TEST erro de teste contato teste@exemplo.com fone 11999999999'));
        });
      }
    } catch (e) { /* teste é acessório */ }
  }

  window.__VE_SENTRY__ = {
    init: init,
    setEventId: setEventId,
    captureNamed: captureNamed,
    measure: measure,
    syntheticTest: syntheticTest,
    isOn: function () { return started; }
  };
})();
