<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Card from 'ds/Card.svelte';
  import Container from 'ds/Container.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import Inline from 'ds/Inline.svelte';
  import LanguageToggle from 'ds/LanguageToggle.svelte';
  import Stack from 'ds/Stack.svelte';
  import Tabs from 'ds/Tabs.svelte';
  import Typography from 'ds/Typography.svelte';

  import PhoneView from './PhoneView.svelte';
  import QuestionsView from './QuestionsView.svelte';
  import RoomView from './RoomView.svelte';
  import { fetchConfig, fetchMe } from './api-client.js';
  import { UI } from './i18n.js';
  import { getQuestionnaire } from './sim-engine.js';
  import { clearAllPollStorage } from './storage.js';

  let { apiBase = '' } = $props();

  let dataMode = $state('simulation');
  let dataModeInitialized = false;
  $effect(() => {
    if (!dataModeInitialized) {
      dataModeInitialized = true;
      const isFileProto = typeof location !== 'undefined' && location.protocol === 'file:';
      if (apiBase && !isFileProto) dataMode = 'live';
    }
  });
  let lang = $state('fr');
  let activeTab = $state('phone');
  let tabsKey = $state(0);
  let resetToken = $state(0);

  // État live (chargé uniquement si apiBase est configuré et dataMode === 'live')
  let liveMe = $state(null);
  let liveStatus = $state('open');
  let liveError = $state('');

  // Saisies manuelles soumises depuis « Le téléphone »
  let manualRows = $state([]);

  const t = $derived(UI[lang] || UI.fr);
  const questionnaire = $derived(getQuestionnaire());
  const isLive = $derived(Boolean(apiBase) && dataMode === 'live');

  const modeItems = $derived([
    { value: 'live', label: t.liveModeLive },
    { value: 'simulation', label: t.liveModeSim },
  ]);

  async function refreshLiveState() {
    if (!apiBase || dataMode !== 'live') return;
    liveError = '';
    try {
      const [cfg, me] = await Promise.all([fetchConfig(apiBase), fetchMe(apiBase)]);
      if (cfg?.status) liveStatus = cfg.status;
      liveMe = me;
    } catch (e) {
      liveError = e instanceof Error ? e.message : String(e);
    }
  }

  $effect(() => {
    if (isLive) {
      void refreshLiveState();
    }
  });

  function handleManualSubmit(row) {
    manualRows = [...manualRows, row];
  }

  function handleResetAll() {
    manualRows = [];
    clearAllPollStorage();
    resetToken += 1;
  }

  function switchTabProgrammatically(nextTab) {
    activeTab = nextTab;
    tabsKey += 1;
  }

  const tabItems = $derived([
    { value: 'phone', label: t.tabs.phone, content: phoneTab },
    { value: 'questions', label: t.tabs.questions, content: questionsTab },
    { value: 'room', label: t.tabs.room, content: roomTab },
  ]);
</script>

{#snippet phoneTab()}
  <PhoneView
    {lang}
    {resetToken}
    mode={isLive ? 'live' : 'simulation'}
    {apiBase}
    me={liveMe}
    pollStatus={liveStatus}
    onManualSubmit={handleManualSubmit}
    onLiveSubmitted={refreshLiveState}
    onGoToRoom={() => switchTabProgrammatically('room')}
  />
{/snippet}

{#snippet questionsTab()}
  <QuestionsView {lang} />
{/snippet}

{#snippet roomTab()}
  <RoomView
    {lang}
    mode={isLive ? 'live' : 'simulation'}
    {apiBase}
    me={liveMe}
    {manualRows}
    onResetAll={handleResetAll}
  />
{/snippet}

<div class="poll-shell">
  <Container size="xl" padding={true}>
    <Stack gap={4}>
      {#if isLive}
        <Alert tone="info" title={t.liveBannerTitle} message={t.liveBannerMessage(apiBase)} />
        {#if liveError}
          <Alert tone="error" title={t.liveError(liveError)} />
        {/if}
      {:else}
        <Alert tone="warning" title={t.simBannerTitle} message={t.simBannerMessage} />
      {/if}

      <!-- En-tête unique (plus de sélecteur A/B/C) -->
      <Card>
        <Stack gap={3}>
          <Inline justify="between" align="center" wrap={true} gap={3}>
            <Stack gap={1}>
              <Typography variant="h2" as="h1">{t.appTitle}</Typography>
              <Typography variant="body-sm" tone="secondary">{t.appSubtitle}</Typography>
            </Stack>

            <Inline align="center" wrap={true} gap={2}>
              {#if apiBase}
                <ContentSwitcher
                  items={modeItems}
                  bind:value={dataMode}
                  label={t.liveModeLabel}
                  size="sm"
                />
              {/if}
              <LanguageToggle
                locale={lang}
                onLocaleChange={(next) => (lang = next)}
                label={t.langLabel}
                frLabel="FR"
                enLabel="EN"
              />
            </Inline>
          </Inline>

          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Inline align="center" wrap={true} gap={2}>
              <Badge tone="info">{questionnaire.name[lang] || questionnaire.name.fr}</Badge>
              <Badge tone="success">{t.questionnaireBadge}</Badge>
            </Inline>
            <Typography variant="body-sm" tone="secondary">{t.questionnaireMeta}</Typography>
          </Inline>
        </Stack>
      </Card>

      {#key tabsKey}
        <Tabs
          items={tabItems}
          activeValue={activeTab}
          label={t.appTitle}
          onchange={(v) => (activeTab = v)}
        />
      {/key}
    </Stack>
  </Container>
</div>
