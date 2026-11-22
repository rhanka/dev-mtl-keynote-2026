// Plays each animation in real time in a tab of an already running Chrome (CDP) and reports fps and the renderer.
// Usage: node tools/gpu-fps.mjs [tower,walk,ledger] [query]
import path from 'node:path'; import { open } from './cdp.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const p = await open('file://' + path.join(here, '../dist/bio.html') + (process.argv[3] ? '?' + process.argv[3] : ''), { w: 1920, h: 1080 });
await p.send('Page.bringToFront'); await p.sleep(2500);
console.log('hidden:', await p.eval('document.hidden'));
console.log('renderer:', await p.eval('window.BioSlide.stats().renderer'));
for (const a of (process.argv[2] || 'tower,walk,ledger').split(',')) {
  await p.eval(`(function(){var b=window.BioSlide;b.setAnim('${a}');b.scrubTo(0,false);})()`); await p.sleep(1500);
  await p.eval('window.BioSlide.resetStats(); window.BioSlide.play(); window.__t0 = performance.now(); 0');
  for (let n = 0; n < 220; n++) { await p.sleep(500); if (!(await p.eval('window.BioSlide.state().playing'))) break; }
  const r = await p.eval('(function(){var s=window.BioSlide.stats(),st=window.BioSlide.state();var el=(performance.now()-window.__t0)/1000;return {anim:st.anim,nominal:st.total,ran:+el.toFixed(1),fps:+(s.frames/el).toFixed(1),worstMs:+s.worst.toFixed(0),verts:s.verts,atlasResets:s.atlasResets};})()');
  console.log(JSON.stringify(r));
}
await p.shot(path.join(here, '../shots/gpu-final.png'));
console.log('errors', JSON.stringify(p.errors.slice(0, 6)));
await p.close();
