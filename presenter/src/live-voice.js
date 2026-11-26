// Live voice (local only): reads edited text aloud in the speaker's cloned voice, sentence by sentence.
// Appended to presenter.js only by a build into presenter/private/ (the local server's presenter); never in site/.
//   LiveVoice.speak(segments, { lang, onSegment, onCue, onState, fallback }) -> Promise<{ played, stopped, silent }>
//     segments: [{ text, cues: [...] }, ...] (or plain strings). A "◆" inside `text` marks where the cue of the same rank
//       fires (cues[0] for the first ◆, ...); it is never spoken. Without ◆ in the text, a cue may carry its own position:
//       { at: 0..1 } or { word: n }; a cue with no position fires when its segment starts.
//     onSegment(i, segment)   a segment starts playing
//     onCue(cue, i)           the voice reaches a cue (word position scaled to the audio duration: approximate)
//     onState(state, i)       'synth' while a segment is waited for (show "synthèse…"), 'play', 'idle'
//     fallback: 'text'        when the voice is unavailable: same callbacks, no sound, at reading pace, instead of rejecting
//   LiveVoice.stop()          stops at once; the pending speak() resolves with { stopped: true }
//   LiveVoice.status()        -> Promise<{ available, reason, cached }>
// The next two segments are synthesised while the current one plays. The server keeps, for each piece, the first take
// without hesitation among several (review/live-voice.mjs) and caches the result.
(function () {
  'use strict';
  var WPM = { fr: 150, en: 160 }, run = 0, audio = null, active = null;
  var api = function () { return ((window.DECK_REVIEW && window.DECK_REVIEW.api) || '__review/api') + '/voice/live'; };
  function fail(msg, code) { var e = new Error(msg); e.code = code || 'voice_unavailable'; return e; }
  var words = function (s) { return s.split(/\s+/).filter(Boolean).length; };

  // { text (spoken, no mark), marks: [{ at: 0..1, cue }] } from one segment
  function parse(seg) {
    if (typeof seg === 'string') seg = { text: seg };
    var raw = String((seg && seg.text) || ''), cues = (seg && seg.cues) || [], parts = raw.split('◆'), marks = [];
    var clean = function (s) { return s.replace(/[¶§]/g, ' ').replace(/\s+/g, ' ').trim(); };
    var total = Math.max(1, words(clean(parts.join(' ')))), seen = 0;
    for (var k = 0; k < parts.length - 1; k++) { seen += words(clean(parts[k])); marks.push({ at: seen / total, cue: k < cues.length ? cues[k] : { index: k } }); }
    if (parts.length === 1) cues.forEach(function (c) {
      var at = c && typeof c.at === 'number' ? c.at : c && typeof c.word === 'number' ? c.word / total : 0;
      marks.push({ at: Math.max(0, Math.min(1, at)), cue: c });
    });
    return { text: clean(parts.join(' ')), marks: marks, words: total };
  }

  function fetchAudio(text, lang) {
    return fetch(api(), { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify({ text: text, lang: lang }) })
      .catch(function () { throw fail('Voix live indisponible : le serveur local ne répond pas.', 'offline'); })
      .then(function (r) {
        if (r.ok) return r.blob();
        if (r.status === 404 || r.status === 405) throw fail('Voix live indisponible : route absente (serveur local sans édition, ou à relancer).', 'no_route');
        return r.json().catch(function () { return {}; }).then(function (j) { throw fail('Voix live indisponible : ' + (j.error || 'erreur ' + r.status), j.code || 'error'); });
      });
  }

  // Plays one blob (or nothing, for `ms` milliseconds, in text fallback); fires the marks on the way. Resolves at the end.
  function play(my, blob, p, ms, onCue, i) {
    return new Promise(function (resolve, reject) {
      var fired = 0, timer = 0, url = '', t0 = Date.now(), done = false;
      var pos = function () { return blob ? (audio.duration > 0 && isFinite(audio.duration) ? audio.currentTime / audio.duration : 0) : (Date.now() - t0) / ms; };
      var tick = function (end) { var x = end ? 2 : pos(); while (fired < p.marks.length && p.marks[fired].at <= x + 0.01) { var m = p.marks[fired++]; if (onCue) try { onCue(m.cue, i); } catch (e) { console.error(e); } } };
      var finish = function (err) { if (done) return; done = true; clearInterval(timer); if (url) URL.revokeObjectURL(url); if (blob) { audio.onended = audio.onerror = null; } active = null; if (err) reject(err); else resolve(); };
      p.marks.sort(function (a, b) { return a.at - b.at; });
      active = function () { if (blob) audio.pause(); finish(); };
      timer = setInterval(function () { if (my !== run) return; tick(false); if (!blob && Date.now() - t0 >= ms) { tick(true); finish(); } }, 40);
      if (!blob) return;
      audio = audio || new Audio(); url = URL.createObjectURL(blob); audio.src = url;
      audio.onended = function () { tick(true); finish(); };
      audio.onerror = function () { finish(fail('Voix live : audio illisible.', 'audio')); };
      var pr = audio.play(); if (pr && pr.catch) pr.catch(function (e) { if (!done) finish(fail('Voix live : lecture refusée par le navigateur (' + (e && e.name) + ').', 'autoplay')); });
    });
  }

  function speak(segments, o) {
    o = o || {}; stop();
    var my = ++run, lang = o.lang === 'en' ? 'en' : o.lang === 'fr' ? 'fr' : /^en/i.test(document.documentElement.lang || '') ? 'en' : 'fr';
    var list = (segments || []).map(parse), state = function (s, i) { if (o.onState) try { o.onState(s, i); } catch (e) { console.error(e); } };
    var silent = false, jobs = [], played = 0;
    var job = function (i) { // one request per segment, started at most once; a segment with no word has no audio
      if (i >= list.length) return null;
      if (!jobs[i]) { jobs[i] = silent || !/[A-Za-z0-9\u00C0-\u024F]/.test(list[i].text) ? Promise.resolve(null) : fetchAudio(list[i].text, lang); jobs[i].catch(function () {}); }
      return jobs[i];
    };
    var step = function (i) {
      if (my !== run) return { played: played, stopped: true, silent: silent };
      if (i >= list.length) { state('idle', -1); return { played: played, stopped: false, silent: silent }; }
      state('synth', i);
      var mine = job(i); job(i + 1); // the second segment is asked for at once: no blank after a short first one
      return mine.catch(function (e) {
        if (o.fallback !== 'text' || my !== run) throw e;
        silent = true; console.warn(e.message + ' Lecture du texte seul.'); state('silent', i); return null;
      }).then(function (blob) {
        if (my !== run) return { played: played, stopped: true, silent: silent };
        job(i + 1); job(i + 2); // pre-synthesis of the next two segments while this one plays (a checked take needs about 4 s)
        state('play', i); if (o.onSegment) try { o.onSegment(i, segments[i]); } catch (e) { console.error(e); }
        var ms = Math.max(600, list[i].words / WPM[lang] * 60000);
        return play(my, blob, list[i], blob ? 0 : (silent ? ms : 0), o.onCue, i).then(function () { if (my === run) played++; return step(i + 1); });
      });
    };
    return Promise.resolve().then(function () { return step(0); }).catch(function (e) { if (my === run) state('idle', -1); throw e; });
  }
  function stop() { run++; if (active) active(); }
  function status() { return fetch(api() + '/status').then(function (r) { return r.ok ? r.json() : { available: false, reason: 'route absente', cached: 0 }; }).catch(function () { return { available: false, reason: 'serveur local injoignable', cached: 0 }; }); }
  window.LiveVoice = { speak: speak, stop: stop, status: status };
})();
