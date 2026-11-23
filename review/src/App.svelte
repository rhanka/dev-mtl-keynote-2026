<script>
  // The two modes of the review module, over the deck page:
  //   comment: the design system's review layer (CommentLayer: pins, clusters, thread panel, orphans) mounted over the
  //            slide on screen, with the slide's 1920 x 1080 stage as its artifact root; picking is the deck's own
  //            (picker.js: any element, or a rectangle), the composer is the kit's CommentComposer.
  //   edit:    click a text, see the source string(s) it comes from, change, preview, confirm (EditPanel.svelte).
  // A thread is anchored on CommentTarget { kind: 'artifact', id: '<slide>:<view>', sectionKey: <a1 anchor> }.
  import { onMount, tick } from 'svelte';
  import CommentLayer from 'ds/CommentLayer.svelte';
  import CommentComposer from 'ds/CommentComposer.svelte';
  import { decodeAnchor } from '@sentropic/design-system-review-core';
  import { createHttpCommentsAdapter } from './http-adapter.js';
  import { createPicker, textOf } from './picker.js';
  import { clearAnchors, elementAnchor, ensureAnchors, regionAnchor } from './anchors.js';
  import { UI, localize } from './i18n.js';
  import EditPanel from './EditPanel.svelte';

  const cfg = window.DECK_REVIEW;
  const Deck = window.Deck, api = cfg.api;
  const me = { actorId: cfg.user.id, kind: 'human', displayLabel: cfg.user.label, color: '#1d4ed8' };
  const adapter = createHttpCommentsAdapter({ base: api, actors: (id) => (id === me.actorId ? me : { actorId: id, kind: 'human', displayLabel: id, color: '#64748b' }) });
  const TENANT = cfg.tenant || 'local';

  let lang = $state(document.documentElement.lang === 'en' ? 'en' : 'fr');
  let mode = $state('off'); // 'off' | 'comment' | 'edit'
  let slide = $state(''), view = $state('');
  let stage = $state(null); // the .ss-stage of the slide on screen (inside its iframe)
  let versions = $state({});
  let comments = $state([]), loadedFor = $state('');
  let hover = $state(null), band = $state(null), pending = $state(null), activeThread = $state(null), panelOpen = $state(true);
  let moved = $state({}), deckThreads = $state([]), listOpen = $state(false), editPick = $state(null), error = $state('');
  let rootEl = $state(), playing = $state(false);
  const L = $derived(UI[lang]);
  const target = $derived({ kind: 'artifact', id: slide + ':' + view });
  const version = $derived(versions[slide] || 'dev');
  const canEdit = cfg.edit && !window.Presenter;
  const openCount = $derived(deckThreads.filter((t) => t.status === 'open').length);
  const movedHere = $derived(Object.values(moved).filter((h) => h === 'rect').length);

  // ---------- deck ----------
  function frameOf() { return document.querySelector('#view iframe.on'); }
  function sync() {
    const s = Deck.state(); slide = s.slide || ''; view = s.view == null ? '' : String(s.view);
    playing = document.body.classList.contains('pz-play'); if (playing && mode !== 'off') setMode('off');
    let st = null; try { const f = frameOf(), d = f && f.contentDocument; st = d && d.readyState !== 'loading' ? d.querySelector('.ss-stage') : null; } catch (e) { st = null; }
    if (st !== stage) stage = st;
  }
  function setMode(m) {
    if (m === mode) m = 'off';
    if (m === 'edit' && !canEdit) return;
    if (pending) pending = null;
    mode = m; hover = band = editPick = null; activeThread = null; listOpen = false; error = '';
    document.body.classList.toggle('rv-on', m !== 'off'); document.body.dataset.rv = m;
    if (m !== 'off') { try { Deck.pause(); } catch (e) { /* no slide yet */ } if (m === 'comment') panelOpen = true; }
  }
  // The deck sizes its header by measuring a clone of it (deck.js fit()) and caches the answer: the toggles are added after
  // its first measure, so the same measure is run once more here (read-only on the deck: only the density level is set).
  function refit() {
    const hd = document.getElementById('hd'), c = hd.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    c.classList.add('meas'); c.setAttribute('aria-hidden', 'true'); document.getElementById('stage').appendChild(c);
    const n = c.querySelector('.hd-nav'); let lv = 0; for (; lv < 8; lv++) { c.dataset.lv = lv; if (n.scrollWidth <= n.clientWidth + 1) break; }
    c.remove(); hd.dataset.lv = lv;
  }
  async function loadConfig() { try { const c = await (await fetch(api + '/config')).json(); versions = c.versions || {}; } catch (e) { /* server gone */ } }
  async function loadDeckThreads() { try { deckThreads = (await (await fetch(api + '/deck/threads')).json()).items || []; } catch (e) { deckThreads = []; } }

  onMount(() => {
    // The two toggles sit in the deck header, before the language switch.
    const box = document.createElement('div'); box.className = 'hd-rv';
    const ICON = { comment: 'M4 5h16v11H9l-5 4z', edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4' };
    const mk = (m) => { const b = document.createElement('button'); b.className = 'rv-tg'; b.dataset.m = m; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[m] + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg><span class="rv-l"></span>'; b.addEventListener('click', () => { setMode(m); b.blur(); }); box.appendChild(b); return b; };
    const bc = mk('comment'), be = canEdit ? mk('edit') : null; const lbl = bc.querySelector('.rv-l'), cnt = document.createElement('i'); cnt.className = 'rv-n'; bc.append(cnt);
    document.getElementById('hd').insertBefore(box, document.getElementById('lang')); refit(); setTimeout(refit, 600);
    const paint = $effect.root(() => { $effect(() => {
      lbl.textContent = L.comment; bc.title = L.commentTip; bc.setAttribute('aria-label', L.comment); bc.setAttribute('aria-pressed', String(mode === 'comment')); bc.classList.toggle('on', mode === 'comment');
      cnt.textContent = openCount; cnt.style.visibility = openCount ? '' : 'hidden';
      if (be) { be.querySelector('.rv-l').textContent = L.edit; be.title = L.editTip; be.setAttribute('aria-label', L.edit); be.setAttribute('aria-pressed', String(mode === 'edit')); be.classList.toggle('on', mode === 'edit'); }
    }); });
    const off = Deck.on((ev) => { if (ev.type === 'lang') lang = ev.lang === 'en' ? 'en' : 'fr'; sync(); });
    const poll = setInterval(sync, 350);
    const key = (e) => { // C / E toggle the modes, Escape leaves (outside the review UI, which keeps its own keys)
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || playing) return;
      if (e.key === 'c' || e.key === 'C') { setMode('comment'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if ((e.key === 'e' || e.key === 'E') && canEdit) { setMode('edit'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.key === 'Escape' && mode !== 'off' && !pending) { setMode('off'); }
    };
    window.addEventListener('keydown', key, true);
    const loc = localize(rootEl, () => lang); const relang = $effect.root(() => { $effect(() => { void lang; loc.refresh(); }); });
    sync(); loadConfig(); loadDeckThreads();
    return () => { off(); clearInterval(poll); window.removeEventListener('keydown', key, true); paint(); relang(); loc.stop(); box.remove(); };
  });

  // ---------- comments of the view on screen ----------
  async function reload() {
    const id = target.id; if (!slide) return;
    try { const rows = await adapter.list(TENANT, { kind: 'artifact', id }); if (id !== target.id) return; comments = rows; loadedFor = id; error = ''; } catch (e) { error = String(e.message || e); }
    loadDeckThreads();
  }
  $effect(() => { if (mode === 'comment' && slide) { void target.id; pending = null; activeThread = null; comments = []; loadedFor = ''; reload(); } });
  // Anchors: stamp the elements the threads of this view point at, and keep the kit measuring while the slide settles.
  const keys = $derived([...new Set(comments.map((c) => c.target.sectionKey).filter(Boolean))]);
  $effect(() => {
    const st = stage; if (mode !== 'comment' || !st || loadedFor !== target.id) return;
    const list = keys; let n = 0;
    const run = () => { if (!st.isConnected) return; try { moved = ensureAnchors(st, list); st.setAttribute('data-commentable', String(++n % 2)); } catch (e) { /* slide mid-rebuild */ } };
    run(); const t = setInterval(run, 600);
    return () => { clearInterval(t); try { clearAnchors(st); st.removeAttribute('data-commentable'); } catch (e) { /* frame gone */ } };
  });

  // ---------- picking ----------
  const toBox = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });
  $effect(() => {
    const st = stage, m = mode; if (m === 'off' || !st) return;
    const win = st.ownerDocument.defaultView; if (!win) return;
    return createPicker(win, {
      stage: () => st, region: m === 'comment', textOnly: m === 'edit', cursor: m === 'edit' ? 'text' : 'crosshair',
      hover: (h) => { hover = h && !pending && !editPick ? toBox(h.rect) : null; },
      band: (r) => { band = r; },
      pick: (p) => { if (m === 'comment') pickComment(st, p); else pickEdit(st, p); },
    });
  });
  function pickComment(st, p) {
    if (pending && pending.draft) return; // a draft is open: finish or cancel it first
    const a = p.kind === 'element' ? elementAnchor(st, p.el, version) : p.kind === 'region' ? regionAnchor(st, p.rect, version) : null;
    if (!a) return;
    const r = p.rect; activeThread = null;
    pending = { ...a, box: toBox(r), quote: p.kind === 'element' ? textOf(p.el).slice(0, 140) : '', draft: '' };
  }
  function pickEdit(st, p) {
    if (p.kind !== 'element') { editPick = { texts: [], box: null, at: Date.now() }; return; }
    const texts = []; for (let e = p.el, n = 0; e && e !== st && n < 4; e = e.parentElement, n++) { const t = textOf(e); if (t && t.length < 1500 && texts[texts.length - 1] !== t) texts.push(t); }
    editPick = { texts, box: toBox(p.rect), at: Date.now() };
  }
  async function submit(body) {
    const p = pending; if (!p) return;
    const c = await adapter.create({ tenant: TENANT, target: { kind: 'artifact', id: target.id, sectionKey: p.sectionKey }, body });
    pending = null; await reload(); activeThread = c.threadId; panelOpen = true;
  }
  const act = (fn) => async (...a) => { try { await fn(...a); error = ''; } catch (e) { error = String(e.message || e); throw e; } finally { await reload(); } };
  const onReply = act((threadId, body) => { const row = comments.find((c) => c.threadId === threadId); return adapter.reply({ tenant: TENANT, target: { kind: 'artifact', id: target.id, ...(row && row.target.sectionKey ? { sectionKey: row.target.sectionKey } : {}) }, threadId, body }); });
  const onResolve = act((threadId) => adapter.setState(TENANT, threadId, 'closed'));
  const onReopen = act((threadId) => adapter.setState(TENANT, threadId, 'open'));
  const onEditComment = act((id, body) => adapter.edit(TENANT, id, body));
  const onDeleteComment = act((id) => adapter.remove(TENANT, id));

  // Where the composer goes: under the picked box, kept inside the window.
  const composerAt = $derived.by(() => { if (!pending) return null; const b = pending.box, w = 352, h = 250; return { left: Math.max(8, Math.min(window.innerWidth - w - 8, b.left)), top: b.top + b.height + 8 + h > window.innerHeight ? Math.max(8, b.top - h - 8) : b.top + b.height + 8 }; });
  const px = (b) => `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
  function go(t) { listOpen = false; Deck.go(t.slide, t.view); setTimeout(() => { sync(); activeThread = t.threadId; panelOpen = true; }, 400); }
  const labelOf = (t) => { const a = t.sectionKey ? decodeAnchor(t.sectionKey) : null; return a && a.t === 'element' && a.aid ? a.aid.split(' | ')[0] : ''; };
  async function afterEdit(res) { // the slide was rebuilt: reload its frame and come back to the same view
    const s = slide, v = view, f = frameOf(); await loadConfig(); if (editPick) editPick.box = null;
    if (f) { stage = null; f.contentWindow.location.reload(); const t0 = Date.now(); const back = () => { let ok = false; try { ok = !!f.contentDocument.querySelector('.ss-stage') && f.contentDocument.readyState === 'complete'; } catch (e) { ok = false; } if (ok || Date.now() - t0 > 8000) { Deck.go(s, v); try { Deck.pause(); } catch (e) { /* ignore */ } sync(); } else setTimeout(back, 150); }; setTimeout(back, 300); }
  }
</script>

<div class="rv" bind:this={rootEl} data-mode={mode}>
  {#if mode !== 'off'}
    <div class="rv-bar" role="status">
      <b>{mode === 'comment' ? L.comment : L.edit}</b><span>{mode === 'comment' ? L.hintComment : L.hintEdit}</span>
      {#if mode === 'comment'}
        <button type="button" class="rv-link" onclick={() => { listOpen = !listOpen; if (listOpen) loadDeckThreads(); }} aria-expanded={listOpen}>{L.all} · {deckThreads.length}</button>
        {#if !panelOpen}<button type="button" class="rv-link" onclick={() => { panelOpen = true; }}>{L.panel}</button>{/if}
      {/if}
      <button type="button" class="rv-link" onclick={() => setMode('off')}>{L.quit}</button>
      {#if movedHere}<em>{movedHere} · {L.moved}</em>{/if}
      {#if error}<em class="rv-err" data-rv-raw>{error}</em>{/if}
    </div>
    {#if listOpen}
      <div class="rv-list" role="dialog" aria-label={L.all}>
        {#if !deckThreads.length}<p>{L.none}</p>{/if}
        {#each deckThreads as t (t.threadId)}
          <button type="button" class="rv-item" data-state={t.status} onclick={() => go(t)}>
            <span class="rv-where" data-rv-raw>{t.slide} · {t.view}</span><span class="rv-st">{t.status === 'open' ? L.open : L.closed}</span>
            <span class="rv-msg" data-rv-raw>{labelOf(t) ? '« ' + labelOf(t) + ' » — ' : ''}{t.rootMessage}</span><span class="rv-cnt" data-rv-raw>{t.messageCount}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if hover}<div class="rv-hover" style={px(hover)}></div>{/if}
    {#if band}<div class="rv-band" style={px(band)}></div>{/if}
  {/if}

  {#if mode === 'comment' && stage}
    <div class="rv-layer" class:rv-nopanel={!panelOpen}>
      {#key stage}
        <CommentLayer rootEl={stage} mode="review" {target} artifactVersion={version} {comments} currentUser={me} canModerate={true}
          activeThreadId={activeThread} {panelOpen} onSelect={(id) => { activeThread = id; if (id) panelOpen = true; }} onPanelClose={() => { panelOpen = false; }}
          {onReply} {onResolve} {onReopen} {onEditComment} {onDeleteComment} />
      {/key}
    </div>
    {#if pending}
      <div class="rv-pending" style={px(pending.box)}></div>
      <div class="rv-composer" style={`left:${composerAt.left}px;top:${composerAt.top}px`}>
        <CommentComposer author={me} quotePreview={pending.quote} autofocus={true} trapFocus={true} onSubmit={submit} onCancel={() => { pending = null; }} onDraftChange={(b) => { if (pending) pending.draft = b; }} />
      </div>
    {/if}
  {/if}

  {#if mode === 'edit' && canEdit}
    {#if editPick && editPick.box}<div class="rv-pending" style={px(editPick.box)}></div>{/if}
    <EditPanel {api} {slide} {lang} {L} pick={editPick} onDone={afterEdit} onClose={() => { editPick = null; }} />
  {/if}
</div>

<style>
  :global(body.rv-on #shield) { display: none !important; }
  /* The two toggles: icons, stacked, 46 px of the 1920 px header in all (labels are the tooltips and the bar below). */
  :global(.hd-rv) { flex: none; display: flex; flex-direction: column; gap: 4px; margin-left: -28px; }
  :global(body.pz-play .hd-rv) { display: none; }
  :global(.hd .rv-tg) { position: relative; display: grid; place-items: center; width: 34px; height: 30px; border: 2px solid var(--navy, #0b0d32); border-radius: 8px; color: var(--navy, #0b0d32); }
  :global(.hd .rv-tg svg) { width: 18px; height: 18px; }
  :global(.hd .rv-tg .rv-l) { display: none; }
  :global(.hd .rv-tg.on) { background: var(--orange, #ff6a00); border-color: var(--orange, #ff6a00); color: #fff; }
  :global(.hd .rv-tg .rv-n) { position: absolute; right: -10px; top: -8px; font-style: normal; font-size: 11px; font-weight: 700; line-height: 16px; min-width: 16px; padding: 0 3px; border-radius: 9px; background: var(--navy, #0b0d32); color: #fff; text-align: center; }
  .rv { font-family: "Inter Variable", system-ui, sans-serif; font-size: 14px; color: #14141a; }
  .rv-bar { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 30; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px 14px; max-width: min(1100px, calc(100vw - 420px)); padding: 8px 14px; border-radius: 10px; background: #14141af2; color: #fff; box-shadow: 0 4px 18px #0005; }
  .rv-bar b { color: #ffc21a; } .rv-bar em { flex-basis: 100%; text-align: center; font-style: normal; font-size: 12px; color: #ffd98a; } .rv-bar em.rv-err { color: #ffb4a8; }
  .rv-link { all: unset; cursor: pointer; padding: 2px 8px; border: 1px solid #fff6; border-radius: 6px; font-size: 13px; } .rv-link:hover, .rv-link:focus-visible { background: #fff2; }
  .rv-hover, .rv-band, .rv-pending { position: fixed; z-index: 20; pointer-events: none; box-sizing: border-box; border-radius: 4px; }
  .rv-hover { border: 2px dashed #1d4ed8; background: #1d4ed814; }
  .rv-band { border: 2px solid #ff6a00; background: #ff6a0022; }
  .rv-pending { border: 2px solid #ff6a00; background: #ff6a0018; }
  .rv-composer { position: fixed; z-index: 40; width: 352px; box-shadow: 0 10px 30px #0004; border-radius: 10px; background: #fff; }
  .rv-layer { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 25; pointer-events: none; }
  .rv-layer :global(.st-review-layer__panel) { position: fixed; right: 12px; top: calc(var(--hd-h, 100px) + 12px); bottom: 64px; width: 380px; display: flex; pointer-events: none; }
  .rv-layer :global(.st-review-panel) { pointer-events: auto; width: 100%; min-width: 0; max-width: none; max-height: 100%; overflow: auto; align-self: flex-start; box-shadow: 0 10px 30px #0003; box-sizing: border-box; }
  .rv-layer :global(.st-review-layer__gutter) { display: none; }
  .rv-list { position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%); z-index: 45; width: min(760px, calc(100vw - 40px)); max-height: 60vh; overflow: auto; padding: 8px; border-radius: 10px; background: #fff; box-shadow: 0 10px 40px #0006; display: grid; gap: 4px; }
  .rv-list p { margin: 8px; color: #556; }
  .rv-item { all: unset; cursor: pointer; display: grid; grid-template-columns: 190px 60px 1fr 28px; gap: 10px; align-items: baseline; padding: 7px 10px; border-radius: 6px; }
  .rv-item:hover, .rv-item:focus-visible { background: #eef2ff; } .rv-item[data-state="closed"] { color: #778; }
  .rv-where { font-weight: 600; } .rv-st { font-size: 12px; color: #0a6; } .rv-item[data-state="closed"] .rv-st { color: #889; }
  .rv-msg { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rv-cnt { text-align: right; color: #667; }
</style>
