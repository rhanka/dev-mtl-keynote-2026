// Remote sync client for the multi-screen deck (connects to the separate sync service via SSE + POST).
// Kept standalone from presenter/src/sync.js so it can be wired in cleanly without touching existing views.
// Usage:
//   var stop = SyncRemote.connect('https://sync.sent-tech.ca', function (state) { ... });
//   SyncRemote.send({ chapter: 'usine/y26', sub: 0, sentence: 0, playing: false });
(function () {
  'use strict';
  var baseUrl = '';
  var source = null;

  function disconnect() {
    if (source) {
      try { source.close(); } catch (e) { /* already closed */ }
      source = null;
    }
  }

  function connect(origin, onState, onStatus) {
    disconnect();
    baseUrl = String(origin || '').replace(/\/$/, '');
    if (!baseUrl) throw new Error('SyncRemote.connect: origin is required');
    if (typeof EventSource === 'undefined') throw new Error('SyncRemote.connect: EventSource is not available');
    if (onStatus) onStatus('connecting');

    var es = new EventSource(baseUrl + '/api/sync/stream', { withCredentials: true });
    source = es;
    es.addEventListener('open', function () {
      if (source === es && onStatus) onStatus('open');
    });
    es.addEventListener('state', function (ev) {
      if (source !== es) return;
      try {
        var state = JSON.parse(ev.data);
        if (typeof onState === 'function') onState(state);
      } catch (e) { /* ignore malformed frame */ }
    });
    es.addEventListener('error', function () {
      if (source === es && onStatus) onStatus('error');
    });

    return function () {
      if (source === es) disconnect();
      else { try { es.close(); } catch (e) { /* already closed */ } }
      if (onStatus) onStatus('closed');
    };
  }

  function getState(origin) {
    var target = String(origin || baseUrl || '').replace(/\/$/, '');
    if (!target) return Promise.reject(new Error('SyncRemote.getState: origin is required'));
    return fetch(target + '/api/sync/state', {
      method: 'GET',
      credentials: 'include',
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        return { ok: r.ok, status: r.status, state: r.ok ? data : null, error: !r.ok && data ? data.error : null };
      });
    });
  }

  function send(cmd) {
    if (!baseUrl) return Promise.reject(new Error('SyncRemote.send: call connect(origin, onState) first'));
    return fetch(baseUrl + '/api/sync/cmd', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'x-review': '1' },
      body: JSON.stringify(cmd),
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok) {
          var err = new Error((data && data.error) || ('HTTP ' + r.status));
          err.status = r.status;
          err.code = data && data.code ? data.code : 'http_error';
          throw err;
        }
        return data;
      });
    });
  }

  var api = { connect: connect, getState: getState, send: send, disconnect: disconnect };
  if (typeof window !== 'undefined') window.SyncRemote = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
