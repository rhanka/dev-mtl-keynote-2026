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
  import { Q, getFormat, getScoredQuestions } from './sim-engine.js';
  import { clearAllPollStorage } from './storage.js';

  let { apiBase = '' } = $props();

  let dataMode = $state('simulation');
  let dataModeInitialized = false;
  $effect(() => {
    if (!dataModeInitialized) {
      dataModeInitialized = true;
      if (apiBase) dataMode = 'live';
    }
  });
  let formatId = $state('C');
  let lang = $state('fr');
  let activeTab = $state('phone');
  let tabsKey = $state(0);
  let resetToken = $state(0);

  // État live (chargé uniquement si apiBase est configuré et dataMode === 'live')
  let liveMe = $state(null);
  let liveStatus = $state('open');
  let liveError = $state('');

  // Saisies manuelles soumises depuis « Le téléphone », classées par série
  let manualByFormat = $state({ A: [], B: [], C: [] });

  const t = $derived(UI[lang] || UI.fr);
  const currentFmt = $derived(getFormat(formatId));
  const scoredCount = $derived(getScoredQuestions(formatId).length);
  const isLive = $derived(Boolean(apiBase) && dataMode === 'live');

  const modeItems = $derived([
    { value: 'live', label: t.liveModeLive },
    { value: 'simulation', label: t.liveModeSim },
  ]);

  const seriesItems = $derived(
    Q.formats.map((f) => ({
      value: f.id,
      label: `${f.id} · ${f.name[lang] || f.name.fr}${f.id === 'C' ? ' ★' : ''}`,
    }))
  );

  async function refreshLiveState() {
    if (!apiBase || dataMode !== 'live') return;
    liveError = '';
    try {
      const [cfg, me] = await Promise.all([fetchConfig(apiBase), fetchMe(apiBase)]);
      if (cfg?.format?.id) formatId = cfg.format.id;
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

  function handleManualSubmit(fid, row) {
    manualByFormat = {
      ...manualByFormat,
      [fid]: [...(manualByFormat[fid] || []), row],
    };
  }

  function handleResetAll() {
    manualByFormat = {
      ...manualByFormat,
      [formatId]: [],
    };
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
    {formatId}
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
  <QuestionsView {formatId} {lang} />
{/snippet}

{#snippet roomTab()}
  <RoomView
    {formatId}
    {lang}
    mode={isLive ? 'live' : 'simulation'}
    {apiBase}
    me={liveMe}
    manualRows={manualByFormat[formatId] || []}
    onResetAll={handleResetAll}
    onLiveFormatChange={(fid) => {
      if (fid) formatId = fid;
    }}
  />
{/snippet}

<div class="poll-shell">
  <Container size="xl" padding={true}>
    <Stack gap={4}>
      <!-- Bandeau SIMULATION ou EN DIRECT -->
      {#if isLive}
        <Alert tone="info" title={t.liveBannerTitle} message={t.liveBannerMessage(apiBase)} />
        {#if liveError}
          <Alert tone="error" title={t.liveError(liveError)} />
        {/if}
      {:else}
        <Alert tone="warning" title={t.simBannerTitle} message={t.simBannerMessage} />
      {/if}

      <!-- En-tête et sélecteurs globaux (série A/B/C et FR/EN) -->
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

          <Inline justify="between" align="center" wrap={true} gap={3}>
            <Inline align="center" wrap={true} gap={2}>
              {#if !isLive}
                <ContentSwitcher
                  items={seriesItems}
                  bind:value={formatId}
                  label={t.seriesLabel}
                  size="md"
                />
              {:else}
                <Badge tone="info">{formatId} · {currentFmt.name[lang] || currentFmt.name.fr}</Badge>
              {/if}
              {#if formatId === 'C'}
                <Badge tone="success">{t.recommended}</Badge>
              {/if}
            </Inline>

            <Typography variant="body-sm" tone="secondary">
              {t.seriesMeta(scoredCount, currentFmt.estimatedSeconds.min, currentFmt.estimatedSeconds.max)}
            </Typography>
          </Inline>
        </Stack>
      </Card>

      <!-- Navigation principale par onglets DS -->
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
