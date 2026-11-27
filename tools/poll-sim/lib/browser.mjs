// Real-browser lane: one Chrome process per participant (own profile, own cookies), all running in parallel.
// Each one does what a person in the room does: opens the poll URL of the QR, gives a (fictitious) e-mail address, signs in
// at the identity provider, answers the questionnaire with its own think time, and checks the confirmation.
//
// Sign-in at auth.sent-tech.ca, as read from the page and the auth-ui sources (NOT a one-click link):
//   /auth/login  →  « S'inscrire »  →  /auth/register: e-mail → 6-digit code received by e-mail → WebAuthn device
//   enrolment (a CDP virtual authenticator stands for the phone's passkey) → back to the poll.
// The code is read from the public yopmail inbox in the same browser, at a low rate. If yopmail shows a human check, the
// lane STOPS and reports it (nothing is bypassed); with --show a person may solve it in the visible window.
// Neither the code nor any link from the e-mail is ever logged.
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { answerQuestion, expectedQuestions, logNormal } from './model.mjs';

export class MailboxBlocked extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const safeUrl = (u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return '(url)'; } };

// ---------- yopmail (public web UI) ----------
async function yopmailCode(ctx, alias, { pollSec, timeoutSec, show, log, shot = async () => {} }) {
  const page = await ctx.newPage();
  try {
   try {
    await page.goto('https://yopmail.com/fr/?login=' + encodeURIComponent(alias), { waitUntil: 'domcontentloaded', timeout: 30000 });
    const challenged = async () => page.frames().some((f) => /challenges\.cloudflare\.com|recaptcha|hcaptcha/.test(f.url()))
      || await page.evaluate(() => /êtes bien humain|are human|captcha/i.test(document.body ? document.body.innerText : '')).catch(() => false);
    let deadline = Date.now() + timeoutSec * 1000;
    for (let n = 0; Date.now() < deadline; n++) {
      await sleep(n === 0 ? 3000 : pollSec * 1000);
      if (await challenged()) {
        if (!show) throw new MailboxBlocked('yopmail asks for a human check (Cloudflare Turnstile) before showing the inbox');
        log('yopmail: human check on screen — waiting for a person to solve it in the window');
        await shot(page, 'yopmail-human-check'); const until = Date.now() + timeoutSec * 1000;
        while (Date.now() < until && await challenged()) await sleep(3000);
        if (await challenged()) throw new MailboxBlocked('yopmail human check not solved within ' + timeoutSec + ' s');
        deadline = Date.now() + timeoutSec * 1000;
      }
      const inbox = page.frame({ name: 'ifinbox' });
      const first = inbox ? inbox.locator('.m').first() : null;
      if (!first || !(await first.count().catch(() => 0))) { await page.locator('#refresh').click({ timeout: 5000 }).catch(() => {}); continue; }
      await first.click({ timeout: 5000 }).catch(() => {});
      await sleep(2500);
      const mail = page.frame({ name: 'ifmail' });
      const text = mail ? await mail.evaluate(() => document.body ? document.body.innerText : '').catch(() => '') : '';
      const link = mail ? await mail.evaluate(() => { const a = [...document.querySelectorAll('a[href]')].find((e) => /auth\.sent-tech\.ca/.test(e.href)); return a ? a.href : ''; }).catch(() => '') : '';
      const code = (/(?<!\d)(\d{6})(?!\d)/.exec(text) || [])[1] || '';
      if (code || link) return { code, link };
      await page.locator('#refresh').click({ timeout: 5000 }).catch(() => {});
    }
    throw new Error('no e-mail from the identity provider within ' + timeoutSec + ' s');
   } catch (e) { await shot(page, 'yopmail-stopped'); throw e; }
  } finally { await page.close().catch(() => {}); }
}

// ---------- the poll page ----------
const readState = (page) => page.evaluate(() => {
  const vis = (e) => !!e && e.offsetParent !== null, q = (s) => [...document.querySelectorAll(s)].filter(vis);
  const card = document.querySelector('.poll-participant-card');
  if (!card) return { step: 'loading' };
  const inputs = q('.poll-participant-card input[type=radio], .poll-participant-card input[type=checkbox]');
  const names = [...new Set(inputs.map((e) => e.name))];
  if (q('[role=dialog] .st-button--primary, dialog .st-button--primary').length) return { step: 'modal' };
  if (q('.poll-participant-card input[type=email]').length) return { step: 'email' };
  if (q('button[data-login-url]').length) return { step: 'link_sent' };
  if (names.includes('poll-entry-scope')) return { step: 'scope' };
  if (names.includes('poll-entry-depth')) return { step: 'depth' };
  if (q('.poll-gate-actions').length) return { step: 'gate', picking: names.includes('poll-deep-themes') };
  if (q('.poll-participant-card textarea').length) return { step: 'open' };
  const qn = names.filter((n) => /^(q-v2-|dual-)/.test(n));
  if (qn.length) return { step: 'question', key: qn.join('|'), groups: qn.map((n) => ({ name: n, multi: inputs.find((e) => e.name === n).type === 'checkbox', values: inputs.filter((e) => e.name === n).map((e) => e.value) })) };
  const okAlert = q('.poll-participant-card .st-alert--success')[0];
  if (okAlert) return { step: 'thanks', text: okAlert.innerText.replace(/\s+/g, ' ').slice(0, 160) };
  return { step: 'unknown', text: card.innerText.replace(/\s+/g, ' ').slice(0, 120) };
}).catch(() => ({ step: 'loading' }));

const primary = (page) => page.locator('.poll-participant-card .st-button--primary:visible').last();

// ---------- auth.sent-tech.ca (written from the auth-ui sources; labels are not relied upon) ----------
async function authStep(page, ctx, p, s, opts) {
  const url = new URL(page.url());
  if (url.pathname.startsWith('/auth/signed-in')) { s.detours++; opts.log('#' + p.n + ' identity provider ended on its own « signed in » page (no way back to the poll) — reopening the poll, as a person would'); await page.goto(opts.pollUrl, { waitUntil: 'domcontentloaded' }); return; }
  const has = async (sel) => (await page.locator(sel + ':visible').count().catch(() => 0)) > 0;
  if (await has('#auth-ui-code-0')) {
    if (s.codeTyped) { await sleep(1500); return; }
    const t = performance.now();
    const mail = await yopmailCode(ctx, p.alias, { pollSec: opts.mailPollSec, timeoutSec: opts.mailTimeoutSec, show: opts.show, log: opts.log, shot: opts.shot });
    s.t.mailWaitMs = Math.round(performance.now() - t);
    if (!mail.code) throw new Error('the e-mail holds no 6-digit code');
    await page.bringToFront();
    for (let i = 0; i < 6; i++) await page.locator('#auth-ui-code-' + i).fill(mail.code[i]);
    s.codeTyped = true; opts.log('#' + p.n + ' code received by e-mail and typed (' + s.t.mailWaitMs + ' ms in the inbox; code not logged)');
    await sleep(1500); return;
  }
  if (await has('#auth-ui-register-email')) {
    if (s.emailSent) { await sleep(1500); return; }
    await page.locator('#auth-ui-register-email').fill(p.email);
    await page.locator('.auth-ui-form button[type=submit]').click();
    s.emailSent = true; await sleep(1500); return;
  }
  if (await has('.auth-ui-section .st-button--primary')) { // « Enregistrer mon appareil WebAuthn » — answered by the virtual authenticator
    await page.locator('.auth-ui-section .st-button--primary:visible').first().click(); s.registered = true; await sleep(2500); return;
  }
  if (url.pathname.startsWith('/auth/login')) {
    if (s.registered) { await page.locator('.st-button--primary:visible').first().click().catch(() => {}); await sleep(2500); return; }
    const reg = page.locator('a[href^="/auth/register"]:visible').first();
    if (await reg.count()) { await reg.click(); await sleep(1200); return; }
  }
  if (/consent/.test(url.pathname) && await has('.st-button--primary')) { await page.locator('.st-button--primary:visible').first().click(); await sleep(1500); return; }
  await sleep(1000);
}

// ---------- one participant ----------
export async function runParticipant(chromium, p, opts) {
  const s = { t: {}, authActions: 0, detours: 0, logins: 0, answered: 0, registered: false, emailSent: false, codeTyped: false };
  const t0 = performance.now(), el = () => Math.round(performance.now() - t0);
  const profileDir = path.join(opts.profilesDir, 'p' + p.n);
  fs.mkdirSync(profileDir, { recursive: true });
  let ctx;
  const shot = async (pg, tag) => { if (!opts.shotsDir) return; try { fs.mkdirSync(opts.shotsDir, { recursive: true }); const f = path.join(opts.shotsDir, 'p' + p.n + '-' + tag + '.png'); await pg.screenshot({ path: f }); (out.shots ||= []).push(f); } catch { /* page gone */ } };
  opts = { ...opts, shot };
  const out = { n: p.n, email: p.email, ok: false, arrivedAtTalkMin: Math.round(p.atMin * 10) / 10, scope: p.profile.defaultScope, depth: p.profile.depthMode };
  try {
    ctx = await chromium.launchPersistentContext(profileDir, {
      executablePath: opts.chrome, headless: opts.headless, env: { ...process.env, ...(opts.display ? { DISPLAY: opts.display } : {}) },
      args: ['--no-first-run', '--no-default-browser-check', '--window-size=430,920', ...(opts.headless ? ['--headless=new'] : [])],
      viewport: { width: 412, height: 860 }, locale: p.n % 4 === 0 ? 'en-CA' : 'fr-CA',
    });
    const page = ctx.pages()[0] || await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable').catch(() => {});
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }).catch(() => {});
    const pollOrigin = new URL(opts.pollUrl).origin, r = p.r;
    // Never insist on the identity provider: a 429 from it, or more than 12 actions on its pages, ends this participant.
    page.on('response', (res) => { try { if (res.status() === 429 && new URL(res.url()).origin !== pollOrigin) s.rateLimited = true; } catch { /* ignore */ } });
    const nQuestions = Math.max(1, expectedQuestions(opts.config, p.profile).length);
    const think = () => sleep(Math.max(120, (logNormal(r, (p.profile.sessionSec * 1000) / (nQuestions + 3), 0.45)) / opts.speed));
    const byId = new Map(opts.config.questions.map((q) => [q.id, q]));
    const stopAfter = p.profile.stopsEarly ? 2 + Math.floor(r() * 4) : Infinity;

    await page.goto(opts.pollUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    s.t.pageOpenMs = el();
    const deadline = performance.now() + opts.participantTimeoutSec * 1000;
    let lastKey = '', same = 0, authSince = 0;
    for (;;) {
      if (performance.now() > deadline) throw new Error('timeout at ' + (lastKey || 'start') + ' (' + safeUrl(page.url()) + ')');
      if (opts.aborted()) throw new MailboxBlocked('lane stopped: mailbox blocked for another participant');
      if (new URL(page.url()).origin !== pollOrigin) {
        if (!authSince) { authSince = performance.now(); s.t.authStartMs = el(); }
        if (s.rateLimited) throw new Error('the identity provider answered 429 (rate limit) — participant stopped, no retry');
        if (!s.codeTyped && !s.emailSent && ++s.authActions > 12) throw new Error('sign-in page: no progress after 12 actions — participant stopped');
        await authStep(page, ctx, p, s, opts); continue;
      }
      if (authSince) { s.t.authMs = Math.round(performance.now() - authSince); authSince = 0; }
      const st = await readState(page);
      const key = st.step + ':' + (st.key || '');
      same = key === lastKey ? same + 1 : 0; lastKey = key;
      if (same > 25) throw new Error('stuck at step ' + st.step + (st.text ? ' (« ' + st.text + ' »)' : ''));
      if (st.step === 'loading' || st.step === 'unknown') { await sleep(400); continue; }
      if (st.step === 'email') {
        if (++s.logins > 4) throw new Error('sign-in loop: back on the e-mail step ' + s.logins + ' times');
        await page.locator('.poll-participant-card input[type=email]').fill(p.email);
        if (p.profile.companyName) await page.locator('.poll-participant-card input[type=text]').first().fill(p.profile.companyName).catch(() => {});
        await think(); await page.locator('.poll-participant-card button[type=submit]').click(); await sleep(300); continue;
      }
      if (st.step === 'link_sent') { s.t.loginClickMs = el(); await Promise.all([page.waitForLoadState('domcontentloaded').catch(() => {}), page.locator('button[data-login-url]').click()]); await sleep(800); continue; }
      if (st.step === 'scope') {
        if (!s.t.signedInMs) s.t.signedInMs = el();
        await think(); await page.locator('input[name="poll-entry-scope"][value="' + p.profile.defaultScope + '"]').check({ force: true }); await primary(page).click(); await sleep(250); continue;
      }
      if (st.step === 'depth') { await think(); await page.locator('input[name="poll-entry-depth"][value="' + p.profile.depthMode + '"]').check({ force: true }); await primary(page).click(); await sleep(250); continue; }
      if (st.step === 'question') {
        if (!s.t.signedInMs) s.t.signedInMs = el();
        await think();
        for (const g of st.groups) {
          const qid = g.name.replace(/^(q-v2-|dual-ent-|dual-per-)/, '').replace(/-(enterprise|personal|both)$/, ''), q = byId.get(qid);
          let want = qid === 'type' ? p.profile.type : q ? answerQuestion(q, r) : g.values[Math.floor(r() * g.values.length)];
          for (const v of [].concat(want).filter((v) => g.values.includes(v))) await page.locator('input[name="' + g.name + '"][value="' + v + '"]').check({ force: true });
        }
        s.answered++;
        if (s.answered >= stopAfter) { await page.locator('.poll-participant-card .st-button--secondary.st-button--sm:visible').last().click(); s.sentPartial = true; await sleep(400); continue; }
        await primary(page).click(); await sleep(250); continue;
      }
      if (st.step === 'modal') { s.t.submitClickMs = el(); await page.locator('[role=dialog] .st-button--primary:visible, dialog .st-button--primary:visible').last().click(); await sleep(500); continue; }
      if (st.step === 'gate') {
        await think();
        const actions = page.locator('.poll-gate-actions button');
        if (p.profile.gate === 'core') { await actions.nth(0).click(); await sleep(250); continue; }
        if (p.profile.gate === 'all') { await actions.nth(1).click(); await sleep(250); continue; }
        if (!st.picking) { await actions.nth(2).click(); await sleep(250); continue; }
        for (const th of p.profile.selectedThemes) await page.locator('input[name="poll-deep-themes"][value="' + th + '"]').check({ force: true });
        await primary(page).click(); await sleep(250); continue;
      }
      if (st.step === 'open') {
        await think();
        if (p.profile.openFeedback) await page.locator('.poll-participant-card textarea').fill(p.profile.openFeedback);
        s.t.submitClickMs = el(); await primary(page).click(); await sleep(500); continue;
      }
      if (st.step === 'thanks') {
        s.t.confirmedMs = el();
        const me = await page.evaluate(async (api) => { try { const res = await fetch(api + '/api/polls/me', { credentials: 'include' }); return await res.json(); } catch (e) { return { error: String(e) }; } }, opts.target);
        await shot(page, 'confirmation'); out.confirmation = st.text; out.serverSubmitted = me.submitted === true;
        out.ok = out.serverSubmitted; if (!out.ok) out.error = 'thank-you screen shown but /api/polls/me does not report a submission';
        break;
      }
    }
  } catch (e) {
    if (ctx) for (const [i, pg] of ctx.pages().entries()) await shot(pg, 'stopped-' + i);
    out.error = String(e && e.message || e).split('\n')[0].replace(/https?:\/\/\S+/g, (u) => safeUrl(u)).slice(0, 300);
    out.blocked = e instanceof MailboxBlocked;
  } finally {
    out.reached = { signInPage: !!s.t.authStartMs, emailAsked: s.emailSent, codeTyped: s.codeTyped, deviceRegistered: s.registered, questionnaire: !!s.t.signedInMs, lastUrl: ctx ? safeUrl((ctx.pages()[0] || { url: () => '' }).url()) : '' }; out.answered = s.answered; out.partial = !!s.sentPartial; out.detours = s.detours; out.timingsMs = { ...s.t, total: el() };
    if (ctx) await ctx.close().catch(() => {});
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
  return out;
}

// Runs the participants in parallel along their arrival times, at most `concurrency` Chrome processes at once (the others queue).
export async function runBrowserLane(chromium, participants, opts) {
  const results = [], t0 = performance.now();
  let active = 0, peak = 0, blocked = false, queuedMaxMs = 0;
  const waiters = [];
  const acquire = async () => { if (active >= opts.concurrency) await new Promise((r) => waiters.push(r)); active++; peak = Math.max(peak, active); };
  const release = () => { active--; const w = waiters.shift(); if (w) w(); };
  await Promise.all(participants.map(async (p) => {
    await sleep((p.atMin * 60000) / opts.speed);
    const due = performance.now();
    await acquire();
    queuedMaxMs = Math.max(queuedMaxMs, performance.now() - due);
    try {
      if (blocked) { results.push({ n: p.n, email: p.email, ok: false, skipped: true, error: 'skipped: mailbox blocked' }); return; }
      opts.log('#' + p.n + ' arrives at talk minute ' + p.atMin.toFixed(1) + ' — ' + p.email + ' (' + p.profile.defaultScope + ', ' + p.profile.depthMode + ')');
      const res = await runParticipant(chromium, p, { ...opts, aborted: () => blocked });
      if (res.blocked) blocked = true;
      opts.log('#' + p.n + (res.ok ? ' confirmed' : ' FAILED: ' + res.error) + ' — ' + res.answered + ' question(s), ' + Math.round(res.timingsMs.total / 100) / 10 + ' s');
      results.push(res);
    } finally { release(); }
  }));
  return { results: results.sort((a, b) => a.n - b.n), peakConcurrentBrowsers: peak, maxQueueWaitMs: Math.round(queuedMaxMs), mailboxBlocked: blocked, wallMs: Math.round(performance.now() - t0) };
}
