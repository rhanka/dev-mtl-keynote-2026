<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import CheckboxGroup from 'ds/CheckboxGroup.svelte';
  import Divider from 'ds/Divider.svelte';
  import Grid from 'ds/Grid.svelte';
  import Inline from 'ds/Inline.svelte';
  import Input from 'ds/Input.svelte';
  import Modal from 'ds/Modal.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import RadioGroup from 'ds/RadioGroup.svelte';
  import Stack from 'ds/Stack.svelte';
  import Stepper from 'ds/Stepper.svelte';
  import Tag from 'ds/Tag.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';

  import {
    buildLoginUrl,
    fetchDraft,
    saveRemoteDraft,
    submitRemotePoll,
  } from './api-client.js';
  import { UI } from './i18n.js';
  import { getFormat, getScoredQuestions, shuffleOptionsForRespondent } from './sim-engine.js';
  import {
    DRAFT_TTL_MS,
    clearDraft,
    hasPasskey,
    loadDraft,
    saveDraft,
    savePasskey,
  } from './storage.js';

  let {
    formatId = 'C',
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
  const fmt = $derived(getFormat(formatId));
  const questions = $derived(getScoredQuestions(formatId));

  // Étapes : 'email' | 'link_sent' | 'questions' | 'thanks'
  let step = $state('email');
  let email = $state('');
  let company = $state('');
  let emailError = $state('');
  let qIndex = $state(0);
  let answers = $state({});
  let expiresAt = $state(0);
  let nowMs = $state(Date.now());
  let restoredBanner = $state(false);
  let returnedSession = $state(false);
  let partialModalOpen = $state(false);
  let submitError = $state('');
  let submittedInfo = $state(null); // { mode: 'complete'|'partial', count, total }
  let passkeySaved = $state(false);
  let lastFormat = $state('');
  let lastReset = $state(0);
  let liveLoaded = $state(false);
  let liveBusy = $state(false);

  // Réinitialise l'état du téléphone lors d'un changement de série ou d'une réinitialisation globale
  $effect(() => {
    if (formatId !== lastFormat || resetToken !== lastReset) {
      lastFormat = formatId;
      lastReset = resetToken;
      liveLoaded = false;
      step = 'email';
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

  // En mode live : si déjà authentifié via auth.sent-tech.ca, restaure le brouillon distant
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
          qIndex = Math.min(res.draft.qIndex || 0, Math.max(0, questions.length - 1));
          expiresAt = res.draft.expiresAt || res.sessionExpiresAt || Date.now() + DRAFT_TTL_MS;
          restoredBanner = Object.keys(answers).length > 0;
          returnedSession = Boolean(res.draft.returned);
        } else {
          expiresAt = res.sessionExpiresAt || Date.now() + DRAFT_TTL_MS;
        }
        step = 'questions';
      } catch (e) {
        submitError = e instanceof Error ? e.message : String(e);
      }
    })();
  });

  // Compte à rebours 30 min (mis à jour toutes les secondes tant que le brouillon est ouvert)
  $effect(() => {
    if (step !== 'questions' && step !== 'link_sent') return;
    nowMs = Date.now();
    const timer = setInterval(() => {
      nowMs = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  });

  const existingDraft = $derived.by(() => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) return null;
    // Dépendance à nowMs et resetToken pour rafraîchir si expiré
    void nowMs;
    void resetToken;
    return loadDraft(formatId, trimmed);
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
    step === 'email' ? 0 : step === 'link_sent' ? 1 : step === 'questions' ? 2 : 3
  );

  const currentQuestion = $derived(questions[qIndex] || questions[0]);

  const displayedOptions = $derived.by(() => {
    if (!currentQuestion) return [];
    const opts = shuffleOptionsForRespondent(currentQuestion, `${formatId}:${email.trim().toLowerCase()}`);
    return opts.map((o) => ({ value: o.id, label: o[lang] || o.fr }));
  });

  const answeredCount = $derived(
    questions.filter((q) => {
      const v = answers[q.id];
      return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '';
    }).length
  );

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
  }

  function persistDraft(nextAnswers, nextQIndex, nextExpires) {
    if (isLive) {
      void saveRemoteDraft(apiBase, {
        answers: nextAnswers,
        qIndex: nextQIndex,
        ...(company.trim() ? { companyName: company.trim() } : {}),
      }).catch((e) => {
        submitError = e instanceof Error ? e.message : String(e);
      });
      return;
    }
    if (!email.trim()) return;
    saveDraft(formatId, email.trim(), {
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
    const found = loadDraft(formatId, cleaned);
    if (found) {
      answers = { ...(found.answers || {}) };
      qIndex = Math.min(found.qIndex || 0, Math.max(0, questions.length - 1));
      expiresAt = found.expiresAt;
      returnedSession = true;
      restoredBanner = true;
    } else {
      answers = {};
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
    qIndex = Math.min(found.qIndex || 0, Math.max(0, questions.length - 1));
    expiresAt = found.expiresAt;
    returnedSession = true;
    restoredBanner = true;
    step = 'questions';
  }

  function handleOpenFromLink() {
    if (!expiresAt || Date.now() >= expiresAt) {
      expiresAt = Date.now() + DRAFT_TTL_MS;
    }
    persistDraft(answers, qIndex, expiresAt);
    step = 'questions';
  }

  function handleSingleChange(qid, val) {
    submitError = '';
    const next = { ...answers, [qid]: val };
    answers = next;
    persistDraft(next, qIndex, expiresAt);
  }

  function handleMultiChange(q, nextValues) {
    submitError = '';
    const excl = new Set(q.exclusive || []);
    const prev = Array.isArray(answers[q.id]) ? answers[q.id] : [];
    let resolved = nextValues;
    // Si une option exclusive vient d'être cochée, elle remplace le reste
    const newlyAddedExcl = nextValues.find((v) => excl.has(v) && !prev.includes(v));
    if (newlyAddedExcl) {
      resolved = [newlyAddedExcl];
    } else if (nextValues.some((v) => !excl.has(v))) {
      resolved = nextValues.filter((v) => !excl.has(v));
    }
    const next = { ...answers, [q.id]: resolved };
    answers = next;
    persistDraft(next, qIndex, expiresAt);
  }

  function goPrev() {
    submitError = '';
    if (qIndex > 0) {
      qIndex -= 1;
      persistDraft(answers, qIndex, expiresAt);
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
      const v = answers[q.id];
      if (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '') {
        cleanAnswers[q.id] = Array.isArray(v) ? v.slice() : v;
      }
    }
    const count = Object.keys(cleanAnswers).length;
    const isComplete = submitMode === 'complete' && count === questions.length;
    if (isLive) {
      liveBusy = true;
      submitError = '';
      try {
        const res = await submitRemotePoll(apiBase, {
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
      type: cleanAnswers.type,
      a: cleanAnswers,
      named: Boolean(company.trim()),
      manual: true,
    };
    onManualSubmit?.(formatId, row);
    clearDraft(formatId, email.trim());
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
            {fmt.id} · {fmt.name[lang] || fmt.name.fr}
          </Typography>
          {#if step === 'questions' && expiresAt > 0}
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

            {#if currentQuestion.type === 'multi'}
              <CheckboxGroup
                name={`q-${formatId}-${currentQuestion.id}`}
                legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                helperText={t.phone.multiHint}
                options={displayedOptions}
                value={Array.isArray(answers[currentQuestion.id]) ? answers[currentQuestion.id] : []}
                onchange={(vals) => handleMultiChange(currentQuestion, vals)}
              />
            {:else}
              <RadioGroup
                name={`q-${formatId}-${currentQuestion.id}`}
                legend={currentQuestion.label[lang] || currentQuestion.label.fr}
                helperText={currentQuestion.type === 'scale' ? t.phone.scaleHint : t.phone.singleHint}
                options={displayedOptions}
                value={typeof answers[currentQuestion.id] === 'string' ? answers[currentQuestion.id] : ''}
                onchange={(val) => handleSingleChange(currentQuestion.id, val)}
              />
            {/if}

            {#if submitError}
              <Alert tone="error" title={submitError} />
            {/if}

            <Inline justify="between" align="center" wrap={true} gap={2}>
              <Button variant="secondary" type="button" disabled={qIndex === 0} onclick={goPrev}>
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
                  disabled={answeredCount === 0}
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
