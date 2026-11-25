<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import CheckboxGroup from 'ds/CheckboxGroup.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import Divider from 'ds/Divider.svelte';
  import Inline from 'ds/Inline.svelte';
  import Input from 'ds/Input.svelte';
  import Modal from 'ds/Modal.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import Radio from 'ds/Radio.svelte';
  import RadioGroup from 'ds/RadioGroup.svelte';
  import Stack from 'ds/Stack.svelte';
  import Stepper from 'ds/Stepper.svelte';
  import Tag from 'ds/Tag.svelte';
  import TileGroup from 'ds/TileGroup.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';

  import {
    buildLoginUrl,
    fetchDraft,
    saveRemoteDraft,
    submitRemotePoll,
  } from './api-client.js';
  import { UI } from './i18n.js';
  import {
    Q,
    getCoreQuestions,
    getQuestionnaire,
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
    apiBase = '',
    me = null,
    pollStatus = 'open',
    onManualSubmit,
    onLiveSubmitted,
    onGoToRoom,
  } = $props();

  const isLive = $derived(mode === 'live' && Boolean(apiBase));
  const t = $derived(UI[lang] || UI.fr);
  const questionnaire = $derived(getQuestionnaire());
  const questions = $derived(getCoreQuestions());

  // Étapes P0 : 'email' | 'link_sent' | 'entry_scope' | 'entry_depth' | 'questions' | 'thanks'
  let step = $state('email');
  let email = $state('');
  let company = $state('');
  let emailError = $state('');
  let defaultScope = $state(''); // aucune pré-sélection à l'entrée
  let scopeError = $state('');
  let depthMode = $state('fast');
  let perQuestionScope = $state({}); // { [qid]: 'enterprise' | 'personal' }
  let qIndex = $state(0);
  let answers = $state({});
  let expiresAt = $state(0);
  let nowMs = $state(Date.now());
  let restoredBanner = $state(false);
  let returnedSession = $state(false);
  let partialModalOpen = $state(false);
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
      perQuestionScope = {};
      qIndex = 0;
      answers = {};
      expiresAt = 0;
      restoredBanner = false;
      returnedSession = false;
      partialModalOpen = false;
      submitError = '';
      submittedInfo = null;
      passkeySaved = hasPasskey(email);
    }
  });

  // Mode live : restaure le brouillon distant si déjà connecté
  $effect(() => {
    if (!isLive || !me?.authenticated || liveLoaded) return;
    liveLoaded = true;
    (async () => {
      try {
        const res = await fetchDraft(apiBase);
        if (res.submitted) {
          submittedInfo = { mode: 'complete', count: questions.length, total: questions.length };
          step = 'thanks';
          return;
        }
        if (res.draft) {
          answers = { ...(res.draft.answers || {}) };
          defaultScope = res.draft.defaultScope || '';
          depthMode = res.draft.depthMode || 'fast';
          qIndex = Math.min(res.draft.qIndex || 0, Math.max(0, questions.length - 1));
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
    if (step !== 'questions' && step !== 'link_sent' && step !== 'entry_scope' && step !== 'entry_depth') return;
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
  const draftExpired = $derived(step === 'questions' && expiresAt > 0 && remainingMs <= 0);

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
          : step === 'questions'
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

  const currentQuestion = $derived(questions[qIndex] || questions[0]);

  const activeScopeForCurrent = $derived.by(() => {
    if (!currentQuestion || !currentQuestion.contextual) return 'enterprise';
    const override = perQuestionScope[currentQuestion.id];
    if (override === 'enterprise' || override === 'personal') return override;
    return defaultScope === 'personal' ? 'personal' : 'enterprise';
  });

  const scopeSwitcherItems = $derived([
    { value: 'enterprise', label: t.phone.scopeEnterprise },
    { value: 'personal', label: t.phone.scopePersonal },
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
        depthMode,
        selectedThemes: [],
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
      selectedThemes: [],
      perQuestionScope,
      answers: nextAnswers,
      qIndex: nextQIndex,
      company: company.trim(),
      expiresAt: nextExpires,
    });
  }

  function handleSendLink(e) {
    e?.preventDefault?.();
    const cleaned = email.trim();
    if (!isValidEmail(cleaned)) {
      emailError = t.phone.emailError;
      return;
    }
    emailError = '';
    if (isLive) {
      if (typeof window !== 'undefined') {
        window.location.href = buildLoginUrl(apiBase, window.location.href, cleaned);
      }
      return;
    }
    const found = loadDraft(cleaned);
    if (found) {
      answers = { ...(found.answers || {}) };
      defaultScope = found.defaultScope || '';
      depthMode = found.depthMode || 'fast';
      perQuestionScope = { ...(found.perQuestionScope || {}) };
      qIndex = Math.min(found.qIndex || 0, Math.max(0, questions.length - 1));
      expiresAt = found.expiresAt;
      returnedSession = true;
      restoredBanner = true;
    } else {
      answers = {};
      defaultScope = '';
      depthMode = 'fast';
      perQuestionScope = {};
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
    perQuestionScope = { ...(found.perQuestionScope || {}) };
    qIndex = Math.min(found.qIndex || 0, Math.max(0, questions.length - 1));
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
    // En mode mono-réponse (enterprise ou personal), déplacer la réponse courante vers le nouveau contexte
    if (defaultScope !== 'both') {
      const existing = answers[currentQuestion.id];
      if (existing && typeof existing === 'object' && !Array.isArray(existing) && existing[prevScope] !== undefined && existing[nextScope] === undefined) {
        const nextAns = { ...answers, [currentQuestion.id]: { [nextScope]: existing[prevScope] } };
        answers = nextAns;
        persistDraft(nextAns, qIndex, expiresAt);
        return;
      }
    }
    persistDraft(answers, qIndex, expiresAt);
  }

  function setQuestionAnswer(q, scopeKey, val) {
    submitError = '';
    let next;
    if (q.contextual) {
      const prevObj = answers[q.id] && typeof answers[q.id] === 'object' && !Array.isArray(answers[q.id]) ? answers[q.id] : {};
      const updated = defaultScope === 'both' ? { ...prevObj, [scopeKey]: val } : { [scopeKey]: val };
      next = { ...answers, [q.id]: updated };
    } else {
      next = { ...answers, [q.id]: val };
    }
    answers = next;
    persistDraft(next, qIndex, expiresAt);
  }

  function handleSingleChange(q, scopeKey, val) {
    setQuestionAnswer(q, scopeKey, val);
  }

  function handleMultiChange(q, scopeKey, nextValues) {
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
    setQuestionAnswer(q, scopeKey, resolved);
  }

  function goPrev() {
    submitError = '';
    if (qIndex > 0) {
      qIndex -= 1;
      persistDraft(answers, qIndex, expiresAt);
    } else {
      step = 'entry_depth';
    }
  }

  function goNext() {
    submitError = '';
    if (qIndex < questions.length - 1) {
      qIndex += 1;
      persistDraft(answers, qIndex, expiresAt);
    }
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

    if (isLive) {
      liveBusy = true;
      submitError = '';
      try {
        const res = await submitRemotePoll(apiBase, {
          defaultScope: effectiveScope,
          depthMode: 'fast',
          selectedThemes: [],
          answers: cleanAnswers,
          partial: !isComplete,
          ...(company.trim() ? { companyName: company.trim() } : {}),
        });
        submittedInfo = {
          mode: res.complete ? 'complete' : 'partial',
          count: res.answeredCount ?? count,
          total: res.totalQuestions ?? questions.length,
        };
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
      depthMode: 'fast',
      selectedThemes: [],
      type: cleanAnswers.type,
      a: cleanAnswers,
      named: Boolean(company.trim()),
      hasOpenFeedback: false,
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
    perQuestionScope = {};
    answers = {};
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
  <div class="poll-phone-col">
    <Card class="poll-phone-card">
      <Stack gap={4}>
        <Inline justify="between" align="center" wrap={true} gap={2}>
          <Typography variant="h4" as="h2">
            {questionnaire.name[lang] || questionnaire.name.fr}
          </Typography>
          {#if (step === 'questions' || step === 'entry_scope' || step === 'entry_depth') && expiresAt > 0}
            <Tag tone={draftExpired ? 'error' : 'info'} size="sm">
              {t.phone.draftBadge(formatCountdown(remainingMs))}
            </Tag>
          {/if}
        </Inline>

        <Stepper steps={t.phone.steps} current={stepIndex} label={t.tabs.phone} />

        <Divider />

        {#if step === 'email'}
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

              {#if existingDraft}
                <Alert
                  tone="info"
                  title={t.phone.resumeDraftTitle}
                  message={t.phone.resumeDraftMsg(
                    Object.keys(existingDraft.answers || {}).length,
                    questions.length,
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

              <Inline justify="end" gap={2}>
                <Button variant="primary" type="submit">{t.phone.sendLinkBtn}</Button>
              </Inline>
            </Stack>
          </form>
        {:else if step === 'link_sent'}
          <Stack gap={4}>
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
              title={Q.entry.scope.privacyNotice[lang] || Q.entry.scope.privacyNotice.fr}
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
                <Tag tone="neutral" size="sm">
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
                  {t.phone.perQuestionScopeHint}
                </Typography>
              </Stack>
            {/if}

            {#if currentQuestion.type === 'multi'}
              {@const curVal = getActiveValue(currentQuestion, activeScopeForCurrent)}
              <CheckboxGroup
                name={`q-v2-${currentQuestion.id}-${activeScopeForCurrent}`}
                legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                helperText={currentQuestion.helperText?.[lang] ||
                  currentQuestion.helperText?.fr ||
                  (currentQuestion.maxSelections ? t.phone.multiMaxHint(currentQuestion.maxSelections) : t.phone.multiHint)}
                options={displayedOptions}
                value={Array.isArray(curVal) ? curVal : []}
                onchange={(vals) => handleMultiChange(currentQuestion, activeScopeForCurrent, vals)}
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
                  onchange={(val) => handleSingleChange(currentQuestion, activeScopeForCurrent, val)}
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
                        onchange={() => handleSingleChange(currentQuestion, activeScopeForCurrent, nspOpt.value)}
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
                onchange={(val) => handleSingleChange(currentQuestion, activeScopeForCurrent, val)}
              />
            {/if}

            {#if submitError}
              <Alert tone="error" title={submitError} />
            {/if}

            <Inline justify="between" align="center" wrap={true} gap={2}>
              <Button variant="secondary" type="button" onclick={goPrev}>
                {t.phone.prevBtn}
              </Button>

              {#if qIndex < questions.length - 1}
                <Button variant="primary" type="button" onclick={goNext}>
                  {t.phone.nextBtn}
                </Button>
              {:else}
                <Button
                  variant="primary"
                  type="button"
                  disabled={answeredCount === 0 || liveBusy}
                  onclick={() => doSubmit('complete')}
                >
                  {t.phone.submitAllBtn}
                </Button>
              {/if}
            </Inline>

            <Divider />

            <Inline justify="between" align="center" wrap={true} gap={2}>
              <Button variant="ghost" size="sm" type="button" onclick={leaveForLater}>
                {t.phone.leaveAndResumeBtn}
              </Button>

              {#if answeredCount > 0 && answeredCount < questions.length}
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
              <Badge tone="success">{t.phone.manualCountedBadge}</Badge>
              <Badge tone="neutral">
                {submittedInfo.count} / {submittedInfo.total}
              </Badge>
            </Inline>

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

            <Inline justify="between" wrap={true} gap={2}>
              <Button variant="ghost" type="button" onclick={startNewParticipant}>
                {t.phone.newPhoneBtn}
              </Button>
              <Button variant="primary" type="button" onclick={() => onGoToRoom?.()}>
                {t.phone.goToRoomBtn}
              </Button>
            </Inline>
          </Stack>
        {/if}
      </Stack>
    </Card>
  </div>

  <div class="poll-side-col">
    <Card>
      <Stack gap={3}>
        <Typography variant="h5" as="h3">{t.phone.sideCardTitle}</Typography>
        <UnorderedList items={t.phone.sideCardItems} />
      </Stack>
    </Card>
  </div>
</div>

<Modal
  open={partialModalOpen}
  title={t.phone.partialModalTitle}
  description={t.phone.partialModalDesc(answeredCount, questions.length)}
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
