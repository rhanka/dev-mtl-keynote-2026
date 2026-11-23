<script>
  // Edit mode: the clicked text -> the source string(s) of the slide it comes from (review/text-index.mjs on the server)
  // -> the new text -> a preview of the exact source line before / after -> confirmation -> the server writes the file and
  // rebuilds the slide. Nothing is written before the confirmation; the result is left as a git diff.
  import Button from 'ds/Button.svelte';
  let { api, slide, lang, L, pick, onDone, onClose } = $props();
  let items = $state([]), chosen = $state(null), value = $state(''), query = $state(''), step = $state('idle'); // idle | pick | preview | busy | done
  let preview = $state(null), result = $state(null), error = $state(''), searched = $state(false);
  const post = async (path, body) => { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error || 'HTTP ' + r.status) + (j.output ? '\n' + j.output : '')); return j; };
  async function find(texts, q) {
    error = ''; preview = null; result = null;
    try { items = (await post('/edit/lookup', { slide, lang, texts, query: q })).items; searched = true; choose(items[0] || null); step = 'pick'; } catch (e) { error = String(e.message || e); }
  }
  function choose(it) { chosen = it; value = it ? it.value : ''; preview = null; }
  let last = 0;
  $effect(() => { if (pick && pick.at !== last) { last = pick.at; query = ''; find(pick.texts, ''); } });
  const edit = () => ({ slide, file: chosen.file, start: chosen.start, end: chosen.end, oldValue: chosen.value, newValue: value });
  async function see() { error = ''; try { preview = await post('/edit/preview', edit()); step = 'preview'; } catch (e) { error = String(e.message || e); } }
  async function write() { error = ''; step = 'busy'; try { result = await post('/edit/apply', edit()); step = 'done'; items = []; chosen = null; await onDone(result); } catch (e) { error = String(e.message || e); step = 'preview'; } }
  function close() { step = 'idle'; items = []; chosen = null; preview = null; result = null; error = ''; searched = false; onClose(); }
</script>

<aside class="ed" aria-label={L.eTitle}>
  <header><h2>{L.eTitle}</h2><span class="ed-slide" data-rv-raw>{slide}</span>{#if step !== 'idle'}<button type="button" class="ed-x" onclick={close} aria-label={L.eClose}>×</button>{/if}</header>
  <form class="ed-search" onsubmit={(e) => { e.preventDefault(); if (query.trim()) find([], query); }}>
    <input type="search" bind:value={query} placeholder={L.eSearch} aria-label={L.eSearch} />
    <Button type="submit" variant="secondary" size="sm">{L.eFind}</Button>
  </form>
  {#if step === 'idle' && !error}<p class="ed-hint">{L.hintEdit}</p>{/if}
  {#if pick && pick.texts.length && step !== 'idle' && step !== 'done'}<p class="ed-clicked"><b>{L.eClicked}</b> <span data-rv-raw>{pick.texts[0].slice(0, 160)}</span></p>{/if}

  {#if step === 'pick'}
    {#if !items.length && searched}<p class="ed-hint">{L.eNone}</p>{/if}
    {#if items.length}
      <div class="ed-list" role="radiogroup" aria-label={L.eSource}>
        {#each items as it (it.file + '@' + it.start)}
          <button type="button" role="radio" aria-checked={chosen === it} class="ed-item" class:on={chosen === it} onclick={() => choose(it)}>
            <span class="ed-val" data-rv-raw>{it.value}</span>
            <span class="ed-meta" data-rv-raw>{it.file}:{it.line} · {it.where}</span><span class="ed-tag" data-exact={it.exact}>{it.exact ? L.eExact : L.ePartial}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if chosen}
      <label class="ed-new"><span>{L.eNew}</span><textarea bind:value rows="4" spellcheck="true" lang={chosen.lang || lang}></textarea></label>
      <div class="ed-actions"><Button type="button" variant="secondary" size="sm" onclick={close}>{L.eCancel}</Button><Button type="button" variant="primary" size="sm" disabled={!value.trim() || value === chosen.value} onclick={see}>{L.ePreview}</Button></div>
    {/if}
  {/if}

  {#if (step === 'preview' || step === 'busy') && preview}
    <div class="ed-diff" data-rv-raw>
      <p class="ed-file">{preview.file}:{preview.line} · {preview.where}</p>
      <pre class="ed-del"><span>−</span>{preview.before}</pre>
      <pre class="ed-add"><span>+</span>{preview.after}</pre>
    </div>
    <p class="ed-hint">{L.eWill} · {L.eNote}</p>
    <div class="ed-actions"><Button type="button" variant="secondary" size="sm" disabled={step === 'busy'} onclick={() => { step = 'pick'; }}>{L.eBack}</Button><Button type="button" variant="primary" size="sm" disabled={step === 'busy'} onclick={write}>{step === 'busy' ? L.eBusy : L.eWrite}</Button></div>
  {/if}

  {#if step === 'done' && result}
    <p class="ed-ok">{L.eDone}</p>
    <pre class="ed-git" data-rv-raw>{result.stat}

{result.diff}</pre>
  {/if}
  {#if error}<pre class="ed-err" data-rv-raw role="alert">{error}</pre>{/if}
</aside>

<style>
  .ed { position: fixed; right: 12px; top: calc(var(--hd-h, 100px) + 12px); z-index: 35; width: 420px; max-height: calc(100vh - var(--hd-h, 100px) - 90px); overflow: auto; box-sizing: border-box; padding: 14px; border-radius: 10px; background: #fff; border: 1px solid #d5dae3; box-shadow: 0 10px 30px #0003; display: grid; gap: 10px; }
  header { display: flex; align-items: baseline; gap: 10px; } h2 { margin: 0; font-size: 16px; } .ed-slide { color: #667; font-size: 13px; flex: 1; }
  .ed-x { all: unset; cursor: pointer; font-size: 20px; line-height: 1; padding: 0 6px; border-radius: 4px; } .ed-x:hover, .ed-x:focus-visible { background: #eef; }
  .ed-search { display: flex; gap: 6px; } .ed-search input { flex: 1; min-width: 0; padding: 6px 8px; border: 1px solid #c5cbd6; border-radius: 6px; font: inherit; }
  .ed-hint { margin: 0; color: #556; font-size: 13px; } .ed-clicked { margin: 0; font-size: 13px; color: #334; } .ed-clicked b { color: #667; font-weight: 600; }
  .ed-list { display: grid; gap: 4px; max-height: 230px; overflow: auto; }
  .ed-item { all: unset; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; padding: 6px 8px; border: 1px solid #d5dae3; border-radius: 6px; }
  .ed-item.on { border-color: #ff6a00; background: #fff6ee; } .ed-item:focus-visible { outline: 2px solid #1d4ed8; }
  .ed-val { grid-column: 1 / -1; font-weight: 600; overflow-wrap: anywhere; } .ed-meta { font-size: 11.5px; color: #667; overflow-wrap: anywhere; font-family: ui-monospace, monospace; }
  .ed-tag { font-size: 11px; padding: 0 6px; border-radius: 8px; background: #e6f6ee; color: #075; align-self: start; } .ed-tag[data-exact="false"] { background: #fff1d6; color: #850; }
  .ed-new { display: grid; gap: 4px; font-size: 13px; color: #556; } textarea { font: inherit; color: #14141a; padding: 8px; border: 1px solid #c5cbd6; border-radius: 6px; resize: vertical; }
  .ed-actions { display: flex; justify-content: flex-end; gap: 8px; }
  .ed-diff { border: 1px solid #d5dae3; border-radius: 6px; overflow: hidden; } .ed-file { margin: 0; padding: 5px 8px; font: 11.5px ui-monospace, monospace; background: #f3f5f9; color: #445; overflow-wrap: anywhere; }
  pre { margin: 0; padding: 6px 8px; font: 12px/1.45 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
  .ed-del { background: #ffecec; color: #7a1010; } .ed-add { background: #e9f9ee; color: #0b5a2a; } .ed-del span, .ed-add span { display: inline-block; width: 14px; font-weight: 700; }
  .ed-ok { margin: 0; font-weight: 600; color: #0b5a2a; } .ed-git { background: #f3f5f9; border-radius: 6px; max-height: 260px; overflow: auto; }
  .ed-err { background: #ffecec; color: #7a1010; border-radius: 6px; }
</style>
