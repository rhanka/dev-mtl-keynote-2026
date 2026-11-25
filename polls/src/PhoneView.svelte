<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import Checkbox from 'ds/Checkbox.svelte';
  import CheckboxGroup from 'ds/CheckboxGroup.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import Divider from 'ds/Divider.svelte';
  import Inline from 'ds/Inline.svelte';
  import Input from 'ds/Input.svelte';
  import Link from 'ds/Link.svelte';
  import Modal from 'ds/Modal.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import Radio from 'ds/Radio.svelte';
  import RadioGroup from 'ds/RadioGroup.svelte';
  import Stack from 'ds/Stack.svelte';
  import Stepper from 'ds/Stepper.svelte';
  import Tag from 'ds/Tag.svelte';
  import Textarea from 'ds/Textarea.svelte';
  import TileGroup from 'ds/TileGroup.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';

  import {
    buildLoginUrl,
    fetchDraft,
    getPollReturnUrl,
    saveRemoteDraft,
    submitRemotePoll,
  } from './api-client.js';
  import { UI } from './i18n.js';
  import {
    Q,
    getCoreQuestions,
    getDeepQuestionsForThemes,
    getOpenQuestion,
    getQuestionnaire,
    getThemes,
    shuffleOptionsForRespondent,
  } from './sim-engine.js';
  import {
    DRAFT_TTL_MS,
    clearDraft,
    hasPasskey,
    loadDraft,
    saveDraft,
    savePasskey,
  } from './storage.js';

  let {
    lang = 'fr',
    resetToken = 0,
    mode = 'simulation',
    surface = 'demo',
    apiBase = '',
    me = null,
    pollStatus = 'open',
    liveChecked = true,
    onManualSubmit,
    onLiveSubmitted,
    onGoToRoom,
  } = $props();

  const isLive = $derived(mode === 'live' && Boolean(apiBase));
  const PENDING_COMPANY_KEY = 'devmtl_poll_pending_company';
  const t = $derived(UI[lang] || UI.fr);
  const questionnaire = $derived(getQuestionnaire());
  const coreQuestions = $derived(getCoreQuestions());
  const allThemes = $derived(getThemes());
  const openQuestion = $derived(getOpenQuestion());

  // Étapes P1 : 'email' | 'link_sent' | 'entry_scope' | 'entry_depth' | 'questions' | 'gate' | 'open' | 'thanks'
  let step = $state('email');
  let email = $state('');
  let company = $state('');
  let emailError = $state('');
  let defaultScope = $state(''); // aucune pré-sélection à l'entrée
  let scopeError = $state('');
  let depthMode = $state('fast');
  let selectedThemes = $state([]); // aucun pré-coché si « Choisir »
  let pickingThemes = $state(false);
  let gateError = $state('');
  let perQuestionScope = $state({}); // { [qid]: 'enterprise' | 'personal' | 'both' }
  let qIndex = $state(0);
  let answers = $state({});
  let openFeedback = $state('');
  let expiresAt = $state(0);
  let nowMs = $state(Date.now());
  let restoredBanner = $state(false);
  let returnedSession = $state(false);
  let partialModalOpen = $state(false);
  let privacyModalOpen = $state(false);
  let submitError = $state('');
  let submittedInfo = $state(null);
  let passkeySaved = $state(false);
  let lastReset = $state(0);
  let liveLoaded = $state(false);
  let liveBusy = $state(false);

  $effect(() => {
    if (resetToken !== lastReset) {
      lastReset = resetToken;
      liveLoaded = false;
      step = 'email';
      defaultScope = '';
      scopeError = '';
      depthMode = 'fast';
      selectedThemes = [];
      pickingThemes = false;
      gateError = '';
      perQuestionScope = {};
      qIndex = 0;
      answers = {};
      openFeedback = '';
      expiresAt = 0;
      restoredBanner = false;
      returnedSession = false;
      partialModalOpen = false;
      privacyModalOpen = false;
      submitError = '';
      submittedInfo = null;
      passkeySaved = hasPasskey(email);
    }
  });

  // Questions actives = tronc (8) + approfondissement des thèmes choisis (filtré si perso seul / autre)
  const activeDeepQuestions = $derived(
    getDeepQuestionsForThemes(selectedThemes, defaultScope || 'enterprise', answers.type || null)
  );
  const questions = $derived([...coreQuestions, ...activeDeepQuestions]);

  // Nombre de questions si « Tout prendre » au palier Q8
  const allDeepCount = $derived(
    getDeepQuestionsForThemes(
      allThemes.map((th) => th.id),
      defaultScope || 'enterprise',
      answers.type || null
    ).length
  );

  // Mode live : restaure le brouillon distant si déjà connecté
  $effect(() => {
    if (!isLive || !me?.authenticated || liveLoaded) return;
    liveLoaded = true;
    try {
      const pending = sessionStorage.getItem(PENDING_COMPANY_KEY);
      if (pending && !company.trim()) company = pending;
    } catch {
      // sessionStorage indisponible
    }
    (async () => {
      try {
        const res = await fetchDraft(apiBase);
        if (res.submitted) {
          try {
            sessionStorage.removeItem(PENDING_COMPANY_KEY);
          } catch {
            // ignore
          }
          submittedInfo = { mode: 'complete', count: coreQuestions.length, total: coreQuestions.length };
          step = 'thanks';
          return;
        }
        if (res.draft) {
          answers = { ...(res.draft.answers || {}) };
          defaultScope = res.draft.defaultScope || '';
          depthMode = res.draft.depthMode || 'fast';
          selectedThemes = Array.isArray(res.draft.selectedThemes) ? res.draft.selectedThemes.slice() : [];
          qIndex = Math.max(0, res.draft.qIndex || 0);
          expiresAt = res.draft.expiresAt || res.sessionExpiresAt || Date.now() + DRAFT_TTL_MS;
          restoredBanner = Object.keys(answers).length > 0;
          returnedSession = Boolean(res.draft.returned);
          step = defaultScope ? 'questions' : 'entry_scope';
        } else {
          expiresAt = res.sessionExpiresAt || Date.now() + DRAFT_TTL_MS;
          step = 'entry_scope';
        }
      } catch (e) {
        submitError = e instanceof Error ? e.message : String(e);
      }
    })();
  });

  $effect(() => {
    if (
      step !== 'questions' &&
      step !== 'link_sent' &&
      step !== 'entry_scope' &&
      step !== 'entry_depth' &&
      step !== 'gate' &&
      step !== 'open'
    ) {
      return;
    }
    nowMs = Date.now();
    const timer = setInterval(() => {
      nowMs = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  });

  const existingDraft = $derived.by(() => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) return null;
    void nowMs;
    void resetToken;
    return loadDraft(trimmed);
  });

  const remainingMs = $derived(expiresAt > 0 ? Math.max(0, expiresAt - nowMs) : 0);
  const draftExpired = $derived(
    (step === 'questions' || step === 'gate' || step === 'open') && expiresAt > 0 && remainingMs <= 0
  );

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const stepIndex = $derived(
    step === 'email'
      ? 0
      : step === 'link_sent'
        ? 1
        : step === 'entry_scope' || step === 'entry_depth'
          ? 2
          : step === 'questions' || step === 'gate' || step === 'open'
            ? 3
            : 4
  );

  const scopeTileItems = $derived(
    (Q.entry?.scope?.options || []).map((o) => ({
      value: o.id,
      label: o[lang] || o.fr,
      description: o.description ? o.description[lang] || o.description.fr : undefined,
    }))
  );

  const depthTileItems = $derived(
    (Q.entry?.depth?.options || []).map((o) => ({
      value: o.id,
      label: o[lang] || o.fr,
      description: o.description ? o.description[lang] || o.description.fr : undefined,
    }))
  );

  const themeCheckboxOptions = $derived(
    allThemes.map((th) => {
      const cnt = getDeepQuestionsForThemes([th.id], defaultScope || 'enterprise', answers.type || null).length;
      return {
        value: th.id,
        label: `${th.label[lang] || th.label.fr} (${cnt} q. · ~1 min)`,
      };
    })
  );

  const currentQuestion = $derived(questions[Math.min(qIndex, Math.max(0, questions.length - 1))]);

  const activeScopeForCurrent = $derived.by(() => {
    if (!currentQuestion || !currentQuestion.contextual) return 'enterprise';
    const override = perQuestionScope[currentQuestion.id];
    if (override === 'enterprise' || override === 'personal' || override === 'both') return override;
    if (defaultScope === 'personal' || defaultScope === 'both') return defaultScope;
    return 'enterprise';
  });

  const scopeSwitcherItems = $derived([
    { value: 'enterprise', label: t.phone.scopeEnterprise },
    { value: 'personal', label: t.phone.scopePersonal },
    { value: 'both', label: t.phone.scopeBoth },
  ]);

  const displayedOptions = $derived.by(() => {
    if (!currentQuestion) return [];
    const opts = shuffleOptionsForRespondent(currentQuestion, `v2:${email.trim().toLowerCase()}`);
    return opts.map((o) => ({ value: o.id, label: o[lang] || o.fr }));
  });

  const bipolarMainOptions = $derived.by(() => {
    if (!currentQuestion || currentQuestion.scaleKind !== 'bipolar') return displayedOptions;
    const ns = new Set(currentQuestion.nonSubstantive || []);
    return displayedOptions.filter((o) => !ns.has(o.value));
  });

  const bipolarNspOptions = $derived.by(() => {
    if (!currentQuestion || currentQuestion.scaleKind !== 'bipolar') return [];
    const ns = new Set(currentQuestion.nonSubstantive || []);
    return displayedOptions.filter((o) => ns.has(o.value));
  });

  function isQuestionAnswered(q) {
    const v = answers[q.id];
    if (v === undefined || v === null || v === '') return false;
    if (q.contextual && typeof v === 'object' && !Array.isArray(v)) {
      const e = v.enterprise;
      const p = v.personal;
      const hasE = Array.isArray(e) ? e.length > 0 : e !== undefined && e !== '';
      const hasP = Array.isArray(p) ? p.length > 0 : p !== undefined && p !== '';
      return hasE || hasP;
    }
    return Array.isArray(v) ? v.length > 0 : true;
  }

  const answeredCount = $derived(questions.filter((q) => isQuestionAnswered(q)).length);
  const coreAnsweredCount = $derived(coreQuestions.filter((q) => isQuestionAnswered(q)).length);

  function getActiveValue(q, scopeKey) {
    const v = answers[q.id];
    if (q.contextual) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        return v[scopeKey];
      }
      return undefined;
    }
    return v;
  }

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
  }

  function persistDraft(nextAnswers, nextQIndex, nextExpires) {
    if (isLive) {
      void saveRemoteDraft(apiBase, {
        defaultScope: defaultScope || null,
        depthMode: selectedThemes.length > 0 ? 'deep' : depthMode,
        selectedThemes,
        answers: nextAnswers,
        qIndex: nextQIndex,
        ...(company.trim() ? { companyName: company.trim() } : {}),
      }).catch((e) => {
        submitError = e instanceof Error ? e.message : String(e);
      });
      return;
    }
    if (!email.trim()) return;
    saveDraft(email.trim(), {
      defaultScope: defaultScope || null,
      depthMode,
      selectedThemes,
      perQuestionScope,
      answers: nextAnswers,
      qIndex: nextQIndex,
      openFeedback,
      company: company.trim(),
      expiresAt: nextExpires,
    });
  }

  const liveLoginUrl = $derived(
    isLive && isValidEmail(email.trim()) ? buildLoginUrl(apiBase, getPollReturnUrl(), email.trim()) : ''
  );

  function handleSendLink(e) {
    e?.preventDefault?.();
    const cleaned = email.trim();
    if (!isValidEmail(cleaned)) {
      emailError = t.phone.emailError;
      return;
    }
    emailError = '';
    submitError = '';
    if (isLive) {
      if (pollStatus === 'closed') {
        submitError = t.livePollClosed;
        return;
      }
      try {
        if (company.trim()) sessionStorage.setItem(PENDING_COMPANY_KEY, company.trim());
        else sessionStorage.removeItem(PENDING_COMPANY_KEY);
      } catch {
        // ignore
      }
      step = 'link_sent';
      return;
    }
    const found = loadDraft(cleaned);
    if (found) {
      answers = { ...(found.answers || {}) };
      defaultScope = found.defaultScope || '';
      depthMode = found.depthMode || 'fast';
      selectedThemes = Array.isArray(found.selectedThemes) ? found.selectedThemes.slice() : [];
      perQuestionScope = { ...(found.perQuestionScope || {}) };
      openFeedback = found.openFeedback || '';
      qIndex = Math.max(0, found.qIndex || 0);
      expiresAt = found.expiresAt;
      returnedSession = true;
      restoredBanner = true;
    } else {
      answers = {};
      defaultScope = '';
      depthMode = 'fast';
      selectedThemes = [];
      pickingThemes = false;
      perQuestionScope = {};
      openFeedback = '';
      qIndex = 0;
      expiresAt = Date.now() + DRAFT_TTL_MS;
      returnedSession = false;
      restoredBanner = false;
      persistDraft(answers, qIndex, expiresAt);
    }
    step = 'link_sent';
  }

  function handleResumeDirect() {
    const found = existingDraft;
    if (!found) return;
    answers = { ...(found.answers || {}) };
    defaultScope = found.defaultScope || '';
    depthMode = found.depthMode || 'fast';
    selectedThemes = Array.isArray(found.selectedThemes) ? found.selectedThemes.slice() : [];
    perQuestionScope = { ...(found.perQuestionScope || {}) };
    openFeedback = found.openFeedback || '';
    qIndex = Math.max(0, found.qIndex || 0);
    expiresAt = found.expiresAt;
    returnedSession = true;
    restoredBanner = true;
    step = defaultScope ? 'questions' : 'entry_scope';
  }

  function handleOpenFromLink() {
    if (!expiresAt || Date.now() >= expiresAt) {
      expiresAt = Date.now() + DRAFT_TTL_MS;
    }
    persistDraft(answers, qIndex, expiresAt);
    step = defaultScope && Object.keys(answers).length > 0 ? 'questions' : 'entry_scope';
  }

  function handleScopeNext() {
    if (!defaultScope) {
      scopeError = t.phone.entryScopeError;
      return;
    }
    scopeError = '';
    persistDraft(answers, qIndex, expiresAt);
    step = 'entry_depth';
  }

  function handleDepthStart() {
    persistDraft(answers, qIndex, expiresAt);
    step = 'questions';
  }

  function handleQuestionScopeSwitch(nextScope) {
    if (!currentQuestion || !currentQuestion.contextual) return;
    const prevScope = activeScopeForCurrent;
    if (nextScope === prevScope) return;
    perQuestionScope = { ...perQuestionScope, [currentQuestion.id]: nextScope };
    // Si on passe d'un seul contexte à l'autre (hors « Les deux »), déplacer la réponse existante
    if (prevScope !== 'both' && nextScope !== 'both') {
      const existing = answers[currentQuestion.id];
      if (
        existing &&
        typeof existing === 'object' &&
        !Array.isArray(existing) &&
        existing[prevScope] !== undefined &&
        existing[nextScope] === undefined
      ) {
        const nextAns = { ...answers, [currentQuestion.id]: { [nextScope]: existing[prevScope] } };
        answers = nextAns;
        persistDraft(nextAns, qIndex, expiresAt);
        return;
      }
    }
    persistDraft(answers, qIndex, expiresAt);
  }

  function setQuestionAnswer(q, scopeKey, val, keepOtherSide = false) {
    submitError = '';
    let next;
    if (q.contextual) {
      const prevObj =
        answers[q.id] && typeof answers[q.id] === 'object' && !Array.isArray(answers[q.id]) ? answers[q.id] : {};
      const updated = keepOtherSide ? { ...prevObj, [scopeKey]: val } : { [scopeKey]: val };
      // Nettoyer clé vide
      if (Array.isArray(val) && val.length === 0) delete updated[scopeKey];
      if (val === '' || val === undefined) delete updated[scopeKey];
      next = { ...answers, [q.id]: updated };
    } else {
      next = { ...answers, [q.id]: val };
    }
    answers = next;
    persistDraft(next, qIndex, expiresAt);
  }

  function handleSingleChange(q, scopeKey, val, keepOtherSide = false) {
    setQuestionAnswer(q, scopeKey, val, keepOtherSide);
  }

  function handleMultiChange(q, scopeKey, nextValues, keepOtherSide = false) {
    const excl = new Set(q.exclusive || []);
    const rawPrev = getActiveValue(q, scopeKey);
    const prev = Array.isArray(rawPrev) ? rawPrev : [];
    let resolved = nextValues;
    const newlyAddedExcl = nextValues.find((v) => excl.has(v) && !prev.includes(v));
    if (newlyAddedExcl) {
      resolved = [newlyAddedExcl];
    } else if (nextValues.some((v) => !excl.has(v))) {
      resolved = nextValues.filter((v) => !excl.has(v));
    }
    if (typeof q.maxSelections === 'number' && resolved.length > q.maxSelections) {
      resolved = resolved.slice(0, q.maxSelections);
    }
    setQuestionAnswer(q, scopeKey, resolved, keepOtherSide);
  }

  function toggleDualMultiOption(q, scopeKey, optionId) {
    const rawPrev = getActiveValue(q, scopeKey);
    const prev = Array.isArray(rawPrev) ? rawPrev : [];
    const nextValues = prev.includes(optionId) ? prev.filter((x) => x !== optionId) : [...prev, optionId];
    handleMultiChange(q, scopeKey, nextValues, true);
  }

  function goPrev() {
    submitError = '';
    if (qIndex === coreQuestions.length && selectedThemes.length > 0) {
      step = 'gate';
      return;
    }
    if (qIndex > 0) {
      qIndex -= 1;
      persistDraft(answers, qIndex, expiresAt);
    } else {
      step = 'entry_depth';
    }
  }

  function goNext() {
    submitError = '';
    // Palier après Q8 (fin du tronc commun)
    if (qIndex === coreQuestions.length - 1 && selectedThemes.length === 0) {
      pickingThemes = depthMode === 'deep';
      gateError = '';
      step = 'gate';
      persistDraft(answers, qIndex, expiresAt);
      return;
    }
    if (qIndex < questions.length - 1) {
      qIndex += 1;
      persistDraft(answers, qIndex, expiresAt);
    } else {
      step = 'open';
      persistDraft(answers, qIndex, expiresAt);
    }
  }

  function handleGateTakeAll() {
    gateError = '';
    depthMode = 'deep';
    selectedThemes = allThemes.map((th) => th.id);
    qIndex = coreQuestions.length;
    step = 'questions';
    persistDraft(answers, qIndex, expiresAt);
  }

  function handleGateStartSelected() {
    if (selectedThemes.length === 0) {
      gateError = t.phone.gateNeedThemeError;
      return;
    }
    gateError = '';
    depthMode = 'deep';
    qIndex = coreQuestions.length;
    step = 'questions';
    persistDraft(answers, qIndex, expiresAt);
  }

  function handleGateSubmitCore() {
    gateError = '';
    depthMode = 'fast';
    selectedThemes = [];
    step = 'open';
    persistDraft(answers, qIndex, expiresAt);
  }

  function leaveForLater() {
    persistDraft(answers, qIndex, expiresAt);
    step = 'email';
  }

  async function doSubmit(submitMode) {
    if (!answers.type) {
      submitError = t.phone.needFirstAnswer;
      partialModalOpen = false;
      return;
    }
    const cleanAnswers = {};
    for (const q of questions) {
      if (isQuestionAnswered(q)) {
        cleanAnswers[q.id] = answers[q.id];
      }
    }
    const count = Object.keys(cleanAnswers).length;
    const isComplete = submitMode === 'complete' && count === questions.length;
    const effectiveScope = defaultScope || 'enterprise';
    const effectiveDepth = selectedThemes.length > 0 ? 'deep' : 'fast';
    const trimmedOpen = openFeedback.trim().slice(0, 280);

    if (isLive) {
      liveBusy = true;
      submitError = '';
      try {
        const res = await submitRemotePoll(apiBase, {
          defaultScope: effectiveScope,
          depthMode: effectiveDepth,
          selectedThemes,
          answers: cleanAnswers,
          partial: !isComplete,
          ...(company.trim() ? { companyName: company.trim() } : {}),
          ...(trimmedOpen ? { openFeedback: trimmedOpen } : {}),
        });
        submittedInfo = {
          mode: res.complete ? 'complete' : 'partial',
          count: res.answeredCount ?? count,
          total: res.totalQuestions ?? questions.length,
        };
        try {
          sessionStorage.removeItem(PENDING_COMPANY_KEY);
        } catch {
          // ignore
        }
        partialModalOpen = false;
        step = 'thanks';
        onLiveSubmitted?.();
      } catch (e) {
        submitError = e?.code === 'poll_closed' ? t.livePollClosed : (e instanceof Error ? e.message : String(e));
        partialModalOpen = false;
      } finally {
        liveBusy = false;
      }
      return;
    }

    const row = {
      enrolled: true,
      returned: returnedSession,
      submitted: true,
      complete: isComplete,
      partial: !isComplete,
      defaultScope: effectiveScope,
      depthMode: effectiveDepth,
      selectedThemes: selectedThemes.slice(),
      type: cleanAnswers.type,
      a: cleanAnswers,
      named: Boolean(company.trim()),
      hasOpenFeedback: Boolean(trimmedOpen),
      manual: true,
    };
    onManualSubmit?.(row);
    clearDraft(email.trim());
    passkeySaved = hasPasskey(email.trim());
    submittedInfo = { mode: isComplete ? 'complete' : 'partial', count, total: questions.length };
    partialModalOpen = false;
    step = 'thanks';
  }

  function handleRegisterPasskey() {
    savePasskey(email.trim() || 'participant@devmtl.ca');
    passkeySaved = true;
  }

  function startNewParticipant() {
    email = '';
    company = '';
    emailError = '';
    defaultScope = '';
    scopeError = '';
    depthMode = 'fast';
    selectedThemes = [];
    pickingThemes = false;
    gateError = '';
    perQuestionScope = {};
    answers = {};
    openFeedback = '';
    qIndex = 0;
    expiresAt = 0;
    restoredBanner = false;
    returnedSession = false;
    submittedInfo = null;
    passkeySaved = false;
    submitError = '';
    step = 'email';
  }
</script>

<div class="poll-phone-layout">
  <div class="poll-phone-frame">
    <div class="poll-phone-notch" aria-hidden="true"></div>
    <Card class="poll-phone-card">
      <Stack gap={4}>
        <Inline justify="between" align="center" wrap={true} gap={2}>
          <Typography variant="h4" as="h2">
            {questionnaire.name[lang] || questionnaire.name.fr}
          </Typography>
          {#if (step === 'questions' || step === 'entry_scope' || step === 'entry_depth' || step === 'gate' || step === 'open') && expiresAt > 0}
            <Tag tone={draftExpired ? 'error' : 'info'} size="sm">
              {t.phone.draftBadge(formatCountdown(remainingMs))}
            </Tag>
          {/if}
        </Inline>

        <Stepper steps={t.phone.steps} current={stepIndex} label={t.tabs.phone} />

        <Divider />

        {#if step === 'email'}
          {#if isLive && surface === 'participant' && !liveChecked}
            <Typography variant="body-sm" tone="secondary">{t.phone.liveCheckingSession}</Typography>
          {:else}
            <form onsubmit={handleSendLink}>
              <Stack gap={4}>
                <Stack gap={1}>
                  <Typography variant="h5" as="h3">{t.phone.emailTitle}</Typography>
                  <Typography variant="body-sm" tone="secondary">{t.phone.emailIntro}</Typography>
                </Stack>

                <Input
                  type="email"
                  label={t.phone.emailFieldLabel}
                  placeholder={t.phone.emailPlaceholder}
                  helperText={t.phone.emailHelper}
                  errorText={emailError}
                  bind:value={email}
                  autocomplete="email"
                  required
                />

                <Input
                  type="text"
                  label={t.phone.companyFieldLabel}
                  placeholder={t.phone.companyPlaceholder}
                  helperText={t.phone.companyHelper}
                  maxlength={80}
                  bind:value={company}
                />

                {#if !isLive && existingDraft}
                  <Alert
                    tone="info"
                    title={t.phone.resumeDraftTitle}
                    message={t.phone.resumeDraftMsg(
                      Object.keys(existingDraft.answers || {}).length,
                      coreQuestions.length,
                      formatCountdown(Math.max(0, existingDraft.expiresAt - nowMs))
                    )}
                  >
                    {#snippet actions()}
                      <Button variant="secondary" size="sm" type="button" onclick={handleResumeDirect}>
                        {t.phone.resumeDraftBtn}
                      </Button>
                    {/snippet}
                  </Alert>
                {/if}

                {#if submitError}
                  <Alert tone="error" title={submitError} />
                {/if}

                <Inline justify="end" gap={2}>
                  <Button variant="primary" type="submit" disabled={isLive && pollStatus === 'closed'}>
                    {t.phone.sendLinkBtn}
                  </Button>
                </Inline>
              </Stack>
            </form>
          {/if}
        {:else if step === 'link_sent'}
          <Stack gap={4}>
            {#if isLive}
              <Alert
                tone="info"
                title={t.phone.liveLinkSentTitle}
                message={t.phone.liveLinkSentMsg(email.trim())}
              />

              <Inline justify="between" wrap={true} gap={2}>
                <Button variant="ghost" type="button" onclick={() => (step = 'email')}>
                  {t.phone.changeEmailBtn}
                </Button>
                <Button
                  variant="primary"
                  type="button"
                  data-login-url={liveLoginUrl}
                  onclick={() => {
                    if (liveLoginUrl && typeof window !== 'undefined') window.location.assign(liveLoginUrl);
                  }}
                >
                  {t.phone.liveContinueAuthBtn}
                </Button>
              </Inline>
            {:else}
              <Alert
                tone="info"
                title={t.phone.linkSentTitle}
                message={t.phone.linkSentMsg(email.trim())}
              />

              <Inline justify="between" wrap={true} gap={2}>
                <Button variant="ghost" type="button" onclick={() => (step = 'email')}>
                  {t.phone.changeEmailBtn}
                </Button>
                <Button variant="primary" type="button" onclick={handleOpenFromLink}>
                  {t.phone.openPollBtn}
                </Button>
              </Inline>
            {/if}
          </Stack>
        {:else if step === 'entry_scope'}
          <Stack gap={4}>
            <Typography variant="h5" as="h3">{t.phone.entryScopeTitle}</Typography>

            <TileGroup
              name="poll-entry-scope"
              legend={Q.entry.scope.label[lang] || Q.entry.scope.label.fr}
              items={scopeTileItems}
              value={defaultScope || undefined}
              onchange={(val) => {
                defaultScope = val;
                scopeError = '';
              }}
            />

            <Alert
              tone="info"
              title={t.phone.sideCardTitle}
              message={t.phone.dataCommitmentSummary}
            />

            {#if scopeError}
              <Alert tone="error" title={scopeError} />
            {/if}

            <Inline justify="end" gap={2}>
              <Button variant="primary" type="button" onclick={handleScopeNext}>
                {t.phone.entryContinueBtn}
              </Button>
            </Inline>
          </Stack>
        {:else if step === 'entry_depth'}
          <Stack gap={4}>
            <Typography variant="h5" as="h3">{t.phone.entryDepthTitle}</Typography>

            <TileGroup
              name="poll-entry-depth"
              legend={Q.entry.depth.label[lang] || Q.entry.depth.label.fr}
              items={depthTileItems}
              value={depthMode}
              onchange={(val) => (depthMode = val)}
            />

            <Typography variant="caption" tone="secondary">
              {Q.entry.depth.timingNote[lang] || Q.entry.depth.timingNote.fr}
            </Typography>

            <Inline justify="between" wrap={true} gap={2}>
              <Button variant="secondary" type="button" onclick={() => (step = 'entry_scope')}>
                {t.phone.entryBackBtn}
              </Button>
              <Button variant="primary" type="button" onclick={handleDepthStart}>
                {t.phone.entryStartBtn}
              </Button>
            </Inline>
          </Stack>
        {:else if step === 'questions' && currentQuestion}
          <Stack gap={4}>
            {#if draftExpired}
              <Alert tone="warning" title={t.phone.draftExpiredTitle} message={t.phone.draftExpiredMsg} />
            {:else if restoredBanner}
              <Alert tone="success" title={t.phone.restoredTitle} message={t.phone.restoredMsg} />
            {/if}

            <Stack gap={2}>
              <Inline justify="between" align="center" wrap={true} gap={2}>
                <Tag tone={currentQuestion.tier === 'deep' ? 'info' : 'neutral'} size="sm">
                  {currentQuestion.moment[lang] || currentQuestion.moment.fr}
                </Tag>
              </Inline>
              <ProgressBar
                value={qIndex + 1}
                max={questions.length}
                showValue={true}
                valueText={`${qIndex + 1} / ${questions.length}`}
                label={t.phone.questionCounter(qIndex + 1, questions.length)}
              />
            </Stack>

            {#if currentQuestion.contextual}
              <Stack gap={1}>
                <Inline justify="between" align="center" wrap={true} gap={2}>
                  <Typography variant="caption" weight="semibold" tone="secondary">
                    {t.phone.perQuestionScopeLabel}
                  </Typography>
                  <ContentSwitcher
                    items={scopeSwitcherItems}
                    value={activeScopeForCurrent}
                    label={t.phone.perQuestionScopeLabel}
                    size="sm"
                    onchange={handleQuestionScopeSwitch}
                  />
                </Inline>
                <Typography variant="caption" tone="secondary">
                  {activeScopeForCurrent === 'both' ? t.phone.dualIndependentHint : t.phone.perQuestionScopeHint}
                </Typography>
              </Stack>
            {/if}

            {#if currentQuestion.contextual && activeScopeForCurrent === 'both'}
              <!-- Mode « Les deux » : grille double colonne sur >= 680 px, cartes empilées sur mobile 390 px -->
              {@const entVal = getActiveValue(currentQuestion, 'enterprise')}
              {@const perVal = getActiveValue(currentQuestion, 'personal')}
              <Stack gap={3}>
                <Stack gap={1}>
                  <Typography variant="h6" as="h4">
                    {currentQuestion.label[lang] || currentQuestion.label.fr}
                  </Typography>
                  {#if currentQuestion.helperText}
                    <Typography variant="caption" tone="secondary">
                      {currentQuestion.helperText[lang] || currentQuestion.helperText.fr}
                    </Typography>
                  {:else if currentQuestion.maxSelections}
                    <Typography variant="caption" tone="secondary">
                      {t.phone.multiMaxHint(currentQuestion.maxSelections)}
                    </Typography>
                  {/if}
                </Stack>

                <div class="poll-dual-desktop">
                  <table class="poll-dual-table" aria-label={currentQuestion.label[lang] || currentQuestion.label.fr}>
                    <thead>
                      <tr>
                        <th>{t.phone.dualOptionHeader}</th>
                        <th class="is-center">{t.phone.dualEnterpriseCol}</th>
                        <th class="is-center">{t.phone.dualPersonalCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each displayedOptions as opt (opt.value)}
                        <tr>
                          <td><Typography variant="body-sm">{opt.label}</Typography></td>
                          <td class="is-center">
                            <span class="poll-dual-cell">
                              {#if currentQuestion.type === 'multi'}
                                <Checkbox
                                  label={`${opt.label} — ${t.phone.dualEnterpriseTitle}`}
                                  aria-label={`${opt.label} — ${t.phone.dualEnterpriseTitle}`}
                                  checked={Array.isArray(entVal) && entVal.includes(opt.value)}
                                  onchange={() => toggleDualMultiOption(currentQuestion, 'enterprise', opt.value)}
                                />
                              {:else}
                                <Radio
                                  name={`dual-ent-${currentQuestion.id}`}
                                  value={opt.value}
                                  label={`${opt.label} — ${t.phone.dualEnterpriseTitle}`}
                                  aria-label={`${opt.label} — ${t.phone.dualEnterpriseTitle}`}
                                  checked={entVal === opt.value}
                                  onchange={() => handleSingleChange(currentQuestion, 'enterprise', opt.value, true)}
                                />
                              {/if}
                            </span>
                          </td>
                          <td class="is-center">
                            <span class="poll-dual-cell">
                              {#if currentQuestion.type === 'multi'}
                                <Checkbox
                                  label={`${opt.label} — ${t.phone.dualPersonalTitle}`}
                                  aria-label={`${opt.label} — ${t.phone.dualPersonalTitle}`}
                                  checked={Array.isArray(perVal) && perVal.includes(opt.value)}
                                  onchange={() => toggleDualMultiOption(currentQuestion, 'personal', opt.value)}
                                />
                              {:else}
                                <Radio
                                  name={`dual-per-${currentQuestion.id}`}
                                  value={opt.value}
                                  label={`${opt.label} — ${t.phone.dualPersonalTitle}`}
                                  aria-label={`${opt.label} — ${t.phone.dualPersonalTitle}`}
                                  checked={perVal === opt.value}
                                  onchange={() => handleSingleChange(currentQuestion, 'personal', opt.value, true)}
                                />
                              {/if}
                            </span>
                          </td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>

                <div class="poll-dual-mobile">
                  <Stack gap={3}>
                    <Card>
                      <Stack gap={2}>
                        <div><Badge tone="info">{t.phone.dualEnterpriseTitle}</Badge></div>
                        {#if currentQuestion.type === 'multi'}
                          <CheckboxGroup
                            name={`mob-ent-${currentQuestion.id}`}
                            aria-label={t.phone.dualEnterpriseTitle}
                            options={displayedOptions}
                            value={Array.isArray(entVal) ? entVal : []}
                            onchange={(vals) => handleMultiChange(currentQuestion, 'enterprise', vals, true)}
                          />
                        {:else}
                          <RadioGroup
                            name={`mob-ent-${currentQuestion.id}`}
                            aria-label={t.phone.dualEnterpriseTitle}
                            options={displayedOptions}
                            value={typeof entVal === 'string' ? entVal : ''}
                            onchange={(val) => handleSingleChange(currentQuestion, 'enterprise', val, true)}
                          />
                        {/if}
                      </Stack>
                    </Card>

                    <Card>
                      <Stack gap={2}>
                        <div><Badge tone="neutral">{t.phone.dualPersonalTitle}</Badge></div>
                        {#if currentQuestion.type === 'multi'}
                          <CheckboxGroup
                            name={`mob-per-${currentQuestion.id}`}
                            aria-label={t.phone.dualPersonalTitle}
                            options={displayedOptions}
                            value={Array.isArray(perVal) ? perVal : []}
                            onchange={(vals) => handleMultiChange(currentQuestion, 'personal', vals, true)}
                          />
                        {:else}
                          <RadioGroup
                            name={`mob-per-${currentQuestion.id}`}
                            aria-label={t.phone.dualPersonalTitle}
                            options={displayedOptions}
                            value={typeof perVal === 'string' ? perVal : ''}
                            onchange={(val) => handleSingleChange(currentQuestion, 'personal', val, true)}
                          />
                        {/if}
                      </Stack>
                    </Card>
                  </Stack>
                </div>
              </Stack>
            {:else if currentQuestion.type === 'multi'}
              {@const curVal = getActiveValue(currentQuestion, activeScopeForCurrent)}
              <CheckboxGroup
                name={`q-v2-${currentQuestion.id}-${activeScopeForCurrent}`}
                legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                helperText={currentQuestion.helperText?.[lang] ||
                  currentQuestion.helperText?.fr ||
                  (currentQuestion.maxSelections ? t.phone.multiMaxHint(currentQuestion.maxSelections) : t.phone.multiHint)}
                options={displayedOptions}
                value={Array.isArray(curVal) ? curVal : []}
                onchange={(vals) => handleMultiChange(currentQuestion, activeScopeForCurrent, vals, false)}
              />
            {:else if currentQuestion.scaleKind === 'bipolar'}
              {@const curVal = getActiveValue(currentQuestion, activeScopeForCurrent)}
              <Stack gap={3}>
                <RadioGroup
                  name={`q-v2-${currentQuestion.id}`}
                  legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                  helperText={currentQuestion.helperText?.[lang] || currentQuestion.helperText?.fr || t.phone.scaleHint}
                  options={bipolarMainOptions}
                  value={typeof curVal === 'string' ? curVal : ''}
                  onchange={(val) => handleSingleChange(currentQuestion, activeScopeForCurrent, val, false)}
                />
                {#if bipolarNspOptions.length > 0}
                  <Divider />
                  <Stack gap={2}>
                    <Typography variant="caption" tone="secondary">{t.phone.bipolarNspLabel}</Typography>
                    {#each bipolarNspOptions as nspOpt (nspOpt.value)}
                      <Radio
                        name={`q-v2-${currentQuestion.id}`}
                        value={nspOpt.value}
                        label={nspOpt.label}
                        checked={curVal === nspOpt.value}
                        onchange={() => handleSingleChange(currentQuestion, activeScopeForCurrent, nspOpt.value, false)}
                      />
                    {/each}
                  </Stack>
                {/if}
              </Stack>
            {:else}
              {@const curVal = getActiveValue(currentQuestion, activeScopeForCurrent)}
              <RadioGroup
                name={`q-v2-${currentQuestion.id}-${activeScopeForCurrent}`}
                legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                helperText={currentQuestion.helperText?.[lang] ||
                  currentQuestion.helperText?.fr ||
                  (currentQuestion.type === 'scale' ? t.phone.scaleHint : t.phone.singleHint)}
                options={displayedOptions}
                value={typeof curVal === 'string' ? curVal : ''}
                onchange={(val) => handleSingleChange(currentQuestion, activeScopeForCurrent, val, false)}
              />
            {/if}

            {#if submitError}
              <Alert tone="error" title={submitError} />
            {/if}

            <Inline justify="between" align="center" wrap={true} gap={2}>
              <Button variant="secondary" type="button" onclick={goPrev}>
                {t.phone.prevBtn}
              </Button>

              <Button variant="primary" type="button" onclick={goNext}>
                {qIndex === coreQuestions.length - 1 && selectedThemes.length === 0
                  ? t.phone.finishCoreBtn
                  : t.phone.nextBtn}
              </Button>
            </Inline>

            <Divider />

            <Inline justify={isLive ? 'end' : 'between'} align="center" wrap={true} gap={2}>
              {#if !isLive}
                <Button variant="ghost" size="sm" type="button" onclick={leaveForLater}>
                  {t.phone.leaveAndResumeBtn}
                </Button>
              {/if}

              {#if answeredCount > 0}
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onclick={() => (partialModalOpen = true)}
                >
                  {t.phone.submitPartialBtn(answeredCount, questions.length)}
                </Button>
              {/if}
            </Inline>
          </Stack>
        {:else if step === 'gate'}
          <!-- Palier après Q8 : Tout prendre / Choisir les thèmes / Envoyer mes 8 réponses -->
          <Stack gap={4}>
            <Stack gap={1}>
              <Typography variant="h5" as="h3">{t.phone.gateTitle}</Typography>
              <Typography variant="body-sm" tone="secondary">{t.phone.gateSubtitle}</Typography>
            </Stack>

            <Stack gap={2}>
              <Button
                variant={depthMode === 'fast' ? 'primary' : 'secondary'}
                type="button"
                onclick={handleGateSubmitCore}
              >
                {t.phone.gateSubmitNowBtn(coreAnsweredCount)}
              </Button>

              <Button
                variant={depthMode === 'deep' && !pickingThemes ? 'primary' : 'secondary'}
                type="button"
                onclick={handleGateTakeAll}
              >
                {t.phone.gateTakeAllBtn(allDeepCount)}
              </Button>

              <Button
                variant="secondary"
                type="button"
                onclick={() => {
                  pickingThemes = !pickingThemes;
                  gateError = '';
                }}
              >
                {t.phone.gatePickThemesBtn}
              </Button>
            </Stack>

            {#if pickingThemes}
              <Divider />
              <CheckboxGroup
                name="poll-deep-themes"
                legend={t.phone.gateThemesLegend}
                helperText={t.phone.gateThemesHelper}
                options={themeCheckboxOptions}
                value={selectedThemes}
                onchange={(vals) => {
                  selectedThemes = vals;
                  gateError = '';
                }}
              />
              {#if gateError}
                <Alert tone="error" title={gateError} />
              {/if}
              <Inline justify="between" wrap={true} gap={2}>
                <Button
                  variant="ghost"
                  type="button"
                  onclick={() => {
                    qIndex = coreQuestions.length - 1;
                    step = 'questions';
                  }}
                >
                  {t.phone.prevBtn}
                </Button>
                <Button variant="primary" type="button" onclick={handleGateStartSelected}>
                  {t.phone.gateStartSelectedBtn(activeDeepQuestions.length)}
                </Button>
              </Inline>
            {:else}
              <Inline justify="start">
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onclick={() => {
                    qIndex = coreQuestions.length - 1;
                    step = 'questions';
                  }}
                >
                  {t.phone.prevBtn}
                </Button>
              </Inline>
            {/if}
          </Stack>
        {:else if step === 'open'}
          <!-- Question ouverte facultative de clôture (280 car., sans identifiant) -->
          <Stack gap={4}>
            <Stack gap={1}>
              <Typography variant="h5" as="h3">{t.phone.openTitle}</Typography>
              <Typography variant="body-sm" tone="secondary">{t.phone.openNote}</Typography>
            </Stack>

            <Textarea
              label={openQuestion?.label?.[lang] || openQuestion?.label?.fr || t.phone.openTitle}
              placeholder={openQuestion?.placeholder?.[lang] || openQuestion?.placeholder?.fr || ''}
              helperText={t.phone.openCharsLeft(openFeedback.length, 280)}
              maxlength={280}
              rows={4}
              bind:value={openFeedback}
            />

            {#if submitError}
              <Alert tone="error" title={submitError} />
            {/if}

            <Inline justify="between" align="center" wrap={true} gap={2}>
              <Button
                variant="secondary"
                type="button"
                onclick={() => {
                  if (selectedThemes.length > 0) {
                    qIndex = questions.length - 1;
                    step = 'questions';
                  } else {
                    step = 'gate';
                  }
                }}
              >
                {t.phone.prevBtn}
              </Button>
              <Button
                variant="primary"
                type="button"
                disabled={answeredCount === 0 || liveBusy}
                onclick={() => doSubmit('complete')}
              >
                {t.phone.openSkipAndSubmitBtn}
              </Button>
            </Inline>
          </Stack>
        {:else if step === 'thanks' && submittedInfo}
          <Stack gap={4}>
            <Alert
              tone="success"
              title={t.phone.thanksTitle}
              message={submittedInfo.mode === 'complete'
                ? t.phone.thanksComplete(submittedInfo.count)
                : t.phone.thanksPartial(submittedInfo.count, submittedInfo.total)}
            />

            <Inline gap={2} wrap={true}>
              {#if !isLive}
                <Badge tone="success">{t.phone.manualCountedBadge}</Badge>
              {/if}
              <Badge tone="neutral">
                {submittedInfo.count} / {submittedInfo.total}
              </Badge>
            </Inline>

            {#if !isLive}
              <Card>
                <Stack gap={2}>
                  <Typography variant="h6" as="h4">{t.phone.passkeyTitle}</Typography>
                  <Typography variant="body-sm" tone="secondary">{t.phone.passkeyDesc}</Typography>
                  <div>
                    {#if passkeySaved}
                      <Badge tone="success">{t.phone.passkeyAdded}</Badge>
                    {:else}
                      <Button variant="secondary" size="sm" type="button" onclick={handleRegisterPasskey}>
                        {t.phone.passkeyBtn}
                      </Button>
                    {/if}
                  </div>
                </Stack>
              </Card>
            {/if}

            <Inline justify={isLive ? 'end' : 'between'} wrap={true} gap={2}>
              {#if !isLive}
                <Button variant="ghost" type="button" onclick={startNewParticipant}>
                  {t.phone.newPhoneBtn}
                </Button>
              {/if}
              <Button variant="primary" type="button" onclick={() => onGoToRoom?.()}>
                {t.phone.goToRoomBtn}
              </Button>
            </Inline>
          </Stack>
        {/if}

        <footer class="poll-phone-footer">
          <Typography variant="caption" tone="secondary">
            <Link
              href="#engagement-donnees"
              variant="muted"
              onclick={(e) => {
                e.preventDefault();
                privacyModalOpen = true;
              }}
            >
              {t.phone.sideCardTitle}
            </Link>
          </Typography>
        </footer>
      </Stack>
    </Card>
  </div>
</div>

<Modal
  open={partialModalOpen}
  title={t.phone.partialModalTitle}
  description={t.phone.partialModalDesc(answeredCount, questions.length)}
  closeLabel={t.phone.closeModalBtn}
  onclose={() => (partialModalOpen = false)}
>
  {#snippet footer()}
    <Inline justify="end" gap={2}>
      <Button variant="ghost" type="button" onclick={() => (partialModalOpen = false)}>
        {t.phone.partialModalCancel}
      </Button>
      <Button variant="primary" type="button" onclick={() => doSubmit('partial')}>
        {t.phone.partialModalConfirm}
      </Button>
    </Inline>
  {/snippet}
</Modal>

<Modal
  open={privacyModalOpen}
  title={t.phone.sideCardTitle}
  closeLabel={t.phone.closeModalBtn}
  onclose={() => (privacyModalOpen = false)}
>
  <UnorderedList items={t.phone.sideCardItems} />
  {#snippet footer()}
    <Inline justify="end">
      <Button variant="primary" type="button" onclick={() => (privacyModalOpen = false)}>
        {t.phone.closeModalBtn}
      </Button>
    </Inline>
  {/snippet}
</Modal>
