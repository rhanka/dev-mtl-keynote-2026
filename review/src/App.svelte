<script>
  // The two modes of the review module, over the deck page:
  //   comment: the design system's review layer (CommentLayer: pins, clusters, thread panel, orphans) mounted over the
  //            slide on screen, with the slide's 1920 x 1080 stage as its artifact root; picking is the deck's own
  //            (picker.js: any element, or a rectangle), the composer is the kit's CommentComposer.
  //   edit:    click a text, see the source string(s) it comes from, change, preview, confirm (EditPanel.svelte).
  // A thread is anchored on CommentTarget { kind: 'artifact', id: '<slide>:<view>', sectionKey: <a1 anchor> }.
  // Online (cfg.remote, set by tools/build-site.mjs with REVIEW_REMOTE): the same comment mode against the remote service
  // (review/remote/), for people signed in at auth.sent-tech.ca only; signed out, the menu says « Connectez-vous pour
  // commenter » with the sign-in (back to the same slide) and nothing is fetched but /api/me. No text editing online.
  // Online, a comment is public once an admin has approved it: its author sees it marked « en attente de validation »,
  // an admin sees them all, with their number and Approuver / Refuser (« À valider »).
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
  const remote = cfg.remote ? String(cfg.remote).replace(/\/$/, '') : '';
  const Deck = window.Deck, api = remote ? remote + '/api' : cfg.api, opts = remote ? { credentials: 'include' } : {};
  let user = $state(cfg.user || null); // local: the person at the keyboard; online: whoever is signed in (null: nobody)
  const me = $derived(user ? { actorId: user.id, kind: 'human', displayLabel: user.label, color: '#1d4ed8' } : null);
  const adapter = createHttpCommentsAdapter({ base: api, credentials: opts.credentials, mark: (s) => (s === 'pending' ? UI[lang].pendingMark : s === 'rejected' ? UI[lang].rejectedMark : ''), onUnauthorized: () => { if (remote) { user = null; setMode('off'); } },
    actors: (id, label) => (me && id === me.actorId ? me : { actorId: id, kind: 'human', displayLabel: label || id, color: '#64748b' }) });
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
  let pendingN = $state(0), pendingItems = $state([]), modOpen = $state(false), notice = $state(''); // moderation (online, admins) and the word to the author
  const admin = $derived(!!(remote && user && user.admin));
  const L = $derived(UI[lang]);
  const target = $derived({ kind: 'artifact', id: slide + ':' + view });
  const version = $derived(versions[slide] || 'dev');
  const canEdit = !!cfg.edit;
  let menuOpen = $state(false), menuAt = $state({ right: 8, top: 90, k: 1 }), menuEl = $state(), menuBtn = null, quiet = 0; // quiet: the presenter needs a moment to stop after a mode is chosen
  const openCount = $derived(deckThreads.filter((t) => t.status === 'open').length);
  const movedHere = $derived(Object.values(moved).filter((h) => h === 'rect').length);

  // ---------- deck ----------
  function frameOf() { return document.querySelector('#view iframe.on'); }
  function sync() {
    const s = Deck.state(); slide = s.slide || ''; view = s.view == null ? '' : String(s.view);
    // The presenter playing again (its own button, Space) ends the mode: nothing is commented or edited over a running talk.
    playing = document.body.classList.contains('pz-play'); if (playing && mode !== 'off' && performance.now() > quiet) setMode('off');
    let st = null; try { const f = frameOf(), d = f && f.contentDocument; st = d && d.readyState !== 'loading' ? d.querySelector('.ss-stage') : null; } catch (e) { st = null; }
    if (st !== stage) stage = st;
  }
  function setMode(m) {
    if (m === mode) m = 'off';
    if (m === 'edit' && !canEdit) return;
    if (m !== 'off' && !user) { if (!menuOpen && menuBtn) menuBtn.click(); return; } // signed out: the menu offers the sign-in
    if (pending) pending = null;
    mode = m; hover = band = editPick = null; activeThread = null; listOpen = false; modOpen = false; error = ''; notice = '';
    document.body.classList.toggle('rv-on', m !== 'off'); document.body.dataset.rv = m;
    menuOpen = false;
    if (m !== 'off') { quiet = performance.now() + 1500; try { Deck.pause(); } catch (e) { /* no slide yet */ } if (m === 'comment') panelOpen = true; }
  }
  async function loadConfig() { if (remote) { versions = cfg.versions || {}; return; } try { const c = await (await fetch(api + '/config')).json(); versions = c.versions || {}; } catch (e) { /* server gone */ } }
  const rank = (t) => { const k = (cfg.slides || []).indexOf(t.slide); return k < 0 ? 1e6 : k; };
  async function loadDeckThreads() {
    if (!user) { deckThreads = []; return; }
    try { const items = (await (await fetch(api + '/deck/threads', opts)).json()).items || []; deckThreads = remote ? items.sort((a, b) => rank(a) - rank(b) || (a.rootMessageAt < b.rootMessageAt ? -1 : 1)) : items; } catch (e) { deckThreads = []; }
    if (admin) loadPending();
  }
  // Admins: the comments awaiting approval, and the two verdicts.
  async function loadPending() {
    try { const r = await fetch(api + '/comments/pending', opts); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); pendingItems = j.items || []; pendingN = pendingItems.length; } catch (e) { pendingItems = []; }
  }
  async function moderate(c, verb) {
    try { const r = await fetch(api + '/comments/' + encodeURIComponent(c.id) + '/' + verb, { method: 'POST', headers: { 'x-review': '1' }, ...opts }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status); error = ''; }
    catch (e) { error = String(e.message || e); }
    await reload();
  }
  // Online: who is signed in (the one call an anonymous visitor's page makes), then that person's view of the deck.
  async function loadMe() { try { const j = await (await fetch(api + '/me', opts)).json(); user = j.user || null; pendingN = j.pending || 0; } catch (e) { user = null; } loadDeckThreads(); }
  function signIn() { location.assign(remote + '/auth/login?return_to=' + encodeURIComponent(location.href)); }
  async function signOut() {
    menuOpen = false; setMode('off'); let url = '';
    try { url = (await (await fetch(api + '/logout', { method: 'POST', headers: { 'x-review': '1' }, ...opts })).json()).url || ''; } catch (e) { /* service gone: signed out here anyway */ }
    user = null; deckThreads = []; pendingItems = []; pendingN = 0; if (url) location.assign(url);
  }

  onMount(() => {
    // One icon in the deck header, just left of the language switch (owner's choice), same box as the header's other icons (.tl: 40 x 40, 24 px drawing). It opens a small menu:
    // Commenter (C) / Modifier un texte (E, with EDIT=1), the mode that is on ticked, and the page of the local switches.
    const hd = document.getElementById('hd'), box = document.createElement('div'); box.className = 'hd-rv';
    box.innerHTML = '<button class="tl rv-tg" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg><i class="rv-n"></i></button>';
    const bt = box.firstChild, cnt = bt.querySelector('.rv-n');
    // The menu itself is drawn by this module (below), over the panels: the header lives inside the deck's stage layer.
    bt.addEventListener('click', () => { const r = bt.getBoundingClientRect(); menuAt = { right: Math.max(8, window.innerWidth - r.right), top: r.bottom + 6, k: r.height / 40 }; menuOpen = !menuOpen; if (menuOpen) tick().then(() => { const f = menuEl && menuEl.querySelector('.on, .rv-mi'); if (f) f.focus(); }); });
    box.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); }); // not the deck's play / pause
    const away = (e) => { if (menuOpen && !box.contains(e.target) && !(menuEl && menuEl.contains(e.target))) menuOpen = false; };
    const blur = () => { menuOpen = false; };
    document.addEventListener('pointerdown', away, true); window.addEventListener('blur', blur); window.addEventListener('resize', blur);
    const lg = document.getElementById('lang'); if (lg && lg.parentNode === hd) hd.insertBefore(box, lg); else hd.appendChild(box); window.dispatchEvent(new Event('resize')); // left of the language switch (owner's choice); the header refits with it
    const paint = $effect.root(() => { $effect(() => {
      const tip = remote ? (user ? L.menuTipC : L.login) : L.menuTip; bt.title = tip; bt.setAttribute('aria-label', tip); bt.classList.toggle('on', mode !== 'off'); bt.dataset.mode = mode; bt.setAttribute('aria-expanded', String(menuOpen));
      const n = admin && pendingN ? pendingN : openCount; cnt.textContent = n; cnt.hidden = !n; cnt.classList.toggle('rv-n-mod', !!(admin && pendingN)); // an admin with comments to approve sees their number first
    }); });
    menuBtn = bt;
    const off = Deck.on((ev) => { if (ev.type === 'lang') lang = ev.lang === 'en' ? 'en' : 'fr'; sync(); });
    const poll = setInterval(sync, 350);
    const key = (e) => { // C / E toggle the modes, Escape leaves (outside the review UI, which keeps its own keys)
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if ((e.key === 'c' || e.key === 'C') && (user || !remote)) { setMode('comment'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if ((e.key === 'e' || e.key === 'E') && canEdit) { setMode('edit'); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.key === 'Escape' && menuOpen) { menuOpen = false; }
      else if (e.key === 'Escape' && mode !== 'off' && !pending) { setMode('off'); }
    };
    window.addEventListener('keydown', key, true);
    const loc = localize(rootEl, () => lang); const relang = $effect.root(() => { $effect(() => { void lang; loc.refresh(); }); });
    sync(); loadConfig(); if (remote) loadMe(); else loadDeckThreads();
    return () => { off(); clearInterval(poll); window.removeEventListener('keydown', key, true); paint(); relang(); loc.stop(); document.removeEventListener('pointerdown', away, true); window.removeEventListener('blur', blur); window.removeEventListener('resize', blur); box.remove(); };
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
    if (remote && user && user.canWrite === false) { error = L.unverified; return; } // the service would refuse the write (403 email_unverified)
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
    let c; try { c = await adapter.create({ tenant: TENANT, target: { kind: 'artifact', id: target.id, sectionKey: p.sectionKey }, body }); error = ''; }
    catch (e) { error = String(e.message || e); return; } // e.g. the server refuses writes from an unverified e-mail
    pending = null; await reload(); activeThread = c.threadId; panelOpen = true; notice = c.moderation === 'pending' ? L.sent : '';
  }
  const act = (fn) => async (...a) => { try { const r = await fn(...a); error = ''; notice = r && r.moderation === 'pending' ? L.sent : ''; } catch (e) { error = String(e.message || e); throw e; } finally { await reload(); } };
  const onReply = act((threadId, body) => { const row = comments.find((c) => c.threadId === threadId); return adapter.reply({ tenant: TENANT, target: { kind: 'artifact', id: target.id, ...(row && row.target.sectionKey ? { sectionKey: row.target.sectionKey } : {}) }, threadId, body }); });
  const onResolve = act((threadId) => adapter.setState(TENANT, threadId, 'closed'));
  const onReopen = act((threadId) => adapter.setState(TENANT, threadId, 'open'));
  const onEditComment = act((id, body) => adapter.edit(TENANT, id, body));
  const onDeleteComment = act((id) => adapter.remove(TENANT, id));

  // Where the composer goes: under the picked box, kept inside the window.
  const composerAt = $derived.by(() => { if (!pending) return null; const b = pending.box, w = 352, h = 250; return { left: Math.max(8, Math.min(window.innerWidth - w - 8, b.left)), top: b.top + b.height + 8 + h > window.innerHeight ? Math.max(8, b.top - h - 8) : b.top + b.height + 8 }; });
  const px = (b) => `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
  function go(t) { listOpen = false; modOpen = false; Deck.go(t.slide, t.view); setTimeout(() => { sync(); activeThread = t.threadId; panelOpen = true; }, 400); }
  const labelOf = (t) => { const a = t.sectionKey ? decodeAnchor(t.sectionKey) : null; return a && a.t === 'element' && a.aid ? a.aid.split(' | ')[0] : ''; };
  async function afterEdit(res) { // the slide was rebuilt: reload its frame and come back to the same view
    const s = slide, v = view, f = frameOf(); await loadConfig(); if (editPick) editPick.box = null;
    if (f) { stage = null; f.contentWindow.location.reload(); const t0 = Date.now(); const back = () => { let ok = false; try { ok = !!f.contentDocument.querySelector('.ss-stage') && f.contentDocument.readyState === 'complete'; } catch (e) { ok = false; } if (ok || Date.now() - t0 > 8000) { Deck.go(s, v); try { Deck.pause(); } catch (e) { /* ignore */ } sync(); } else setTimeout(back, 150); }; setTimeout(back, 300); }
  }
</script>

<div class="rv" bind:this={rootEl} data-mode={mode}>
  {#if menuOpen}
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="rv-menu" role="menu" aria-label={L.menuTip} bind:this={menuEl} style={`right:${menuAt.right}px;top:${menuAt.top}px;transform:scale(${menuAt.k})`}
      onkeydown={(e) => { const l = [...menuEl.querySelectorAll('.rv-mi')], k = l.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { l[(k + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); e.preventDefault(); } else if (e.key === 'Escape') { menuOpen = false; if (menuBtn) menuBtn.focus(); e.preventDefault(); } }}>
      {#if !user}<p class="rv-note" data-m="note">{L.login}</p><button type="button" class="rv-mi rv-signin" role="menuitem" data-m="login" onclick={signIn}><span class="rv-ck" aria-hidden="true"></span><span>{L.signIn}</span><kbd>↗</kbd></button>{:else}
      <button type="button" class="rv-mi" class:on={mode === 'comment'} role="menuitemradio" aria-checked={mode === 'comment'} data-m="comment" onclick={() => setMode('comment')}><span class="rv-ck" aria-hidden="true">{mode === 'comment' ? '✓' : ''}</span><span>{L.comment}</span><kbd>C</kbd></button>{/if}
      {#if admin}<button type="button" class="rv-mi" role="menuitem" data-m="moderate" onclick={() => { if (mode !== 'comment') setMode('comment'); menuOpen = false; modOpen = true; loadPending(); }}><span class="rv-ck" aria-hidden="true"></span><span>{L.toValidate}</span><kbd class:rv-todo={pendingN > 0} data-rv-raw>{pendingN}</kbd></button>{/if}
      {#if remote && user}<button type="button" class="rv-mi rv-hub" role="menuitem" data-m="logout" onclick={signOut}><span class="rv-ck" aria-hidden="true"></span><span>{L.logout} <small data-rv-raw>· {user.label}</small></span><kbd>↗</kbd></button>{/if}
      {#if canEdit}<button type="button" class="rv-mi" class:on={mode === 'edit'} role="menuitemradio" aria-checked={mode === 'edit'} data-m="edit" onclick={() => setMode('edit')}><span class="rv-ck" aria-hidden="true">{mode === 'edit' ? '✓' : ''}</span><span>{L.editText}</span><kbd>E</kbd></button>{/if}
      {#if cfg.hub}<a class="rv-mi rv-hub" role="menuitem" data-m="hub" href={cfg.hub} target="_blank" rel="noopener" onclick={() => { menuOpen = false; }}><span class="rv-ck" aria-hidden="true"></span><span>{L.hub}</span><kbd>↗</kbd></a>{/if}
    </div>
  {/if}
  {#if mode !== 'off'}
    <div class="rv-bar" role="status">
      <b>{mode === 'comment' ? L.comment : L.editText}</b><span>{mode === 'comment' ? L.hintComment : L.hintEdit}</span>
      {#if mode === 'comment'}
        <button type="button" class="rv-link" onclick={() => { listOpen = !listOpen; modOpen = false; if (listOpen) loadDeckThreads(); }} aria-expanded={listOpen}>{L.all} · {deckThreads.length}</button>
        {#if admin}<button type="button" class="rv-link rv-mod" class:rv-todo={pendingN > 0} data-m="moderate" onclick={() => { modOpen = !modOpen; listOpen = false; if (modOpen) loadPending(); }} aria-expanded={modOpen}>{L.toValidate} <i class="rv-badge" data-rv-raw>{pendingN}</i></button>{/if}
        {#if !panelOpen}<button type="button" class="rv-link" onclick={() => { panelOpen = true; }}>{L.panel}</button>{/if}
      {/if}
      <button type="button" class="rv-link" onclick={() => setMode('off')}>{L.quit}</button>
      {#if movedHere}<em>{movedHere} · {L.moved}</em>{/if}
      {#if notice && !error}<em class="rv-ok">{notice}</em>{/if}
      {#if error}<em class="rv-err" data-rv-raw>{error}</em>{/if}
    </div>
    {#if modOpen && admin}
      <div class="rv-list rv-modlist" role="dialog" aria-label={L.toValidate}>
        {#if !pendingItems.length}<p>{L.noPending}</p>{/if}
        {#each pendingItems as c (c.id)}
          <div class="rv-pend">
            <button type="button" class="rv-where rv-goto" data-rv-raw title={L.seeIt} onclick={() => go(c)}>{c.slide} · {c.view}</button>
            <span class="rv-who" data-rv-raw>{(c.author && (c.author.displayLabel || c.author.id)) || ''}</span>
            <span class="rv-body" data-rv-raw>{c.body}</span>
            <span class="rv-acts"><button type="button" class="rv-yes" data-m="approve" onclick={() => moderate(c, 'approve')}>{L.approve}</button><button type="button" class="rv-no" data-m="reject" onclick={() => moderate(c, 'reject')}>{L.reject}</button></span>
          </div>
        {/each}
      </div>
    {/if}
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

  {#if mode === 'comment' && stage && me}
    <div class="rv-layer" class:rv-nopanel={!panelOpen}>
      {#key stage}
        <CommentLayer rootEl={stage} mode="review" {target} artifactVersion={version} {comments} currentUser={me} canModerate={remote ? !!user.admin : true}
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
  /* The presenter's own controls (toolbar, "Reprendre") leave the bottom of the window to the bar of the mode. */
  :global(body.rv-on #pz-bar), :global(body.rv-on #pz-resume) { display: none !important; }
  /* The one icon of the header: in the header's right padding (56 px, 24 px at the densest level), out of the flow. */
  :global(.hd-rv) { position: relative; flex: none; display: flex; align-items: center; margin-right: 10px; }
  :global(.hd[data-lv="8"] .hd-rv) { margin-right: 4px; } :global(.hd[data-lv="8"] .rv-tg) { width: 24px; }
  :global(.hd .rv-tg) { position: relative; }
  :global(.hd .rv-tg.on) { opacity: 1; background: var(--orange, #ff6a00); color: #fff; }
  :global(.hd .rv-tg .rv-n) { position: absolute; right: -2px; top: -2px; font-style: normal; font-size: 11px; font-weight: 700; line-height: 16px; min-width: 16px; padding: 0 3px; box-sizing: border-box; border-radius: 9px; background: var(--navy, #0b0d32); color: #fff; text-align: center; }
  :global(.hd .rv-tg .rv-n[hidden]) { display: none; }
  .rv-menu { position: fixed; z-index: 60; transform-origin: 100% 0; min-width: 280px; padding: 8px; display: flex; flex-direction: column; background: #fff; border: 1px solid #d5dae3; border-radius: 12px; box-shadow: 0 12px 32px -8px rgb(1 5 94 / 0.28), 0 2px 6px rgb(0 0 0 / 0.08); }
  .rv-mi { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 22px 1fr auto; align-items: center; gap: 6px; font-size: 17px; line-height: 28px; font-weight: 500; color: #01055e; padding: 8px 14px; border-radius: 8px; }
  .rv-mi:hover, .rv-mi:focus-visible { background: #eef0fb; color: #e8702a; } .rv-mi.on { font-weight: 650; }
  .rv-ck { color: #e8702a; font-weight: 700; }
  .rv-mi kbd { font: 600 12px ui-monospace, monospace; color: #6b7280; border: 1px solid #d5dae3; border-radius: 4px; padding: 0 6px; line-height: 20px; }
  .rv-hub { margin-top: 4px; border-top: 1px solid #d5dae3; border-radius: 0 0 8px 8px; font-size: 15px; color: #4a4f8f; }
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
  .rv-note { margin: 4px 14px 6px; font-size: 16px; line-height: 22px; font-weight: 600; color: #01055e; }
  .rv-signin { background: #01055e; color: #fff; } .rv-signin:hover, .rv-signin:focus-visible { background: #e8702a; color: #fff; } .rv-signin kbd { color: #fff; border-color: #fff8; }
  .rv-mi kbd.rv-todo { background: #e8702a; border-color: #e8702a; color: #fff; }
  :global(.hd .rv-tg .rv-n.rv-n-mod) { background: var(--orange, #ff6a00); }
  .rv-bar em.rv-ok { color: #b9f6ca; }
  .rv-badge { font-style: normal; font-weight: 700; margin-left: 4px; padding: 0 6px; border-radius: 9px; background: #fff3; } .rv-todo .rv-badge { background: #ff6a00; color: #fff; }
  .rv-pend { display: grid; grid-template-columns: 170px 120px 1fr auto; gap: 10px; align-items: baseline; padding: 7px 10px; border-radius: 6px; } .rv-pend:hover { background: #f6f7fb; }
  .rv-goto { all: unset; cursor: pointer; font-weight: 600; text-decoration: underline; } .rv-who { color: #556; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rv-body { white-space: pre-wrap; overflow-wrap: anywhere; }
  .rv-acts { display: flex; gap: 6px; } .rv-acts button { all: unset; cursor: pointer; padding: 3px 10px; border-radius: 6px; font-size: 13px; font-weight: 600; border: 1px solid; }
  .rv-yes { background: #0a7a4b; border-color: #0a7a4b; color: #fff; } .rv-no { color: #b3261e; border-color: #b3261e; } .rv-acts button:hover, .rv-acts button:focus-visible { filter: brightness(1.15); outline: 2px solid #1d4ed8; outline-offset: 1px; }
  .rv-msg { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rv-cnt { text-align: right; color: #667; }
</style>
