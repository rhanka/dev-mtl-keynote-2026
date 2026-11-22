// Quick look at the preview: node presenter/tools/smoke.mjs [url-hash]  → shots/smoke-*.png, console errors
import path from 'node:path'; import { openTab } from './cdp.mjs';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), url = 'file://' + path.join(P, 'preview/index.html') + (process.argv[2] || '');
const t = await openTab(undefined, { width: 1920, height: 1080 });
await t.goto(url); await t.until('window.Presenter && Presenter.state().id', 20000);
await t.sleep(2500); console.log(JSON.stringify(await t.eval('(()=>{const s=Presenter.state();delete s.track;return s})()')));
await t.shot(path.join(P, 'shots/smoke-1-idle.png'));
await t.eval('Presenter.play()'); await t.sleep(5000);
console.log(JSON.stringify(await t.eval('(()=>{const s=Presenter.state();delete s.track;return s})()')));
await t.shot(path.join(P, 'shots/smoke-2-playing.png'));
await t.eval('Presenter.set("timer",true);document.getElementById("pz-timerb").click();document.getElementById("pz-timerb").click()'); await t.sleep(6000);
await t.eval('document.body.classList.add("hint")'); await t.shot(path.join(P, 'shots/smoke-3-timer.png'));
console.log(JSON.stringify(await t.eval('(()=>{const s=Presenter.state();delete s.track;return s})()')));
console.log('console:', t.logs.length ? t.logs.join('\n') : 'no error'); await t.close();
