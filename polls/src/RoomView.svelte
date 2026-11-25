<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import BarChart from 'ds/BarChart.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import Divider from 'ds/Divider.svelte';
  import EmptyState from 'ds/EmptyState.svelte';
  import ForceGraph from 'ds/ForceGraph.svelte';
  import Grid from 'ds/Grid.svelte';
  import Inline from 'ds/Inline.svelte';
  import KpiCard from 'ds/KpiCard.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import Select from 'ds/Select.svelte';
  import Slider from 'ds/Slider.svelte';
  import Stack from 'ds/Stack.svelte';
  import Table from 'ds/Table.svelte';
  import Tag from 'ds/Tag.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';

  import { UI } from './i18n.js';
  import {
    ASSUMPTIONS,
    MIN_CELL,
    MIN_TYPE_SIZE,
    TYPES,
    analyseRows,
    buildAgentDossier,
    generateCohort,
    getFormat,
  } from './sim-engine.js';

  let {
    formatId = 'C',
    lang = 'fr',
    manualRows = [],
    onResetAll,
  } = $props();

  const t = $derived(UI[lang] || UI.fr);
  const fmt = $derived(getFormat(formatId));

  // Paramètres de simulation
  let participants = $state(ASSUMPTIONS.defaultOpeners);
  let noOpenPct = $state(ASSUMPTIONS.defaultNoOpenPct);
  let speed = $state('5');

  // État du flux : 'idle' | 'running' | 'paused' | 'closed'
  let feedStatus = $state('idle');
  let cohort = $state([]);
  let processed = $state(0);
  let graphProcessed = $state(0);
  let statsProcessed = $state(0);
  let selectedNodeId = $state(null);
  let selectedQuestionId = $state('all');

  let rafId = 0;
  let lastFrameTs = 0;
  let lastStatsTs = 0;
  let lastGraphTs = 0;
  let floatProcessed = 0;
  let prevFormat = $state('');

  const speedItems = [
    { value: '1', label: '×1' },
    { value: '5', label: '×5' },
    { value: '20', label: '×20' },
  ];

  // Si on change de série, remet le flux à zéro proprement
  $effect(() => {
    if (formatId !== prevFormat) {
      prevFormat = formatId;
      stopLoop();
      feedStatus = 'idle';
      cohort = [];
      processed = 0;
      statsProcessed = 0;
      graphProcessed = 0;
      floatProcessed = 0;
      selectedNodeId = null;
      selectedQuestionId = 'all';
    }
  });

  // Nettoyage rAF au démontage
  $effect(() => {
    return () => stopLoop();
  });

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function ensureCohort() {
    if (cohort.length !== participants) {
      cohort = generateCohort(formatId, participants, noOpenPct);
    }
  }

  function tick(ts) {
    if (feedStatus !== 'running') return;
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    // 12 participants/s à ×1, 60/s à ×5, 240/s à ×20 (1 000 en ~4,2 s)
    const rate = 12 * Number(speed || 5);
    floatProcessed = Math.min(cohort.length, floatProcessed + dt * rate);
    const nextInt = Math.floor(floatProcessed);
    processed = nextInt;

    const done = nextInt >= cohort.length;
    if (done || ts - lastStatsTs >= 120) {
      statsProcessed = nextInt;
      lastStatsTs = ts;
    }
    if (done || ts - lastGraphTs >= 320) {
      graphProcessed = nextInt;
      lastGraphTs = ts;
    }

    if (done) {
      stopLoop();
      feedStatus = 'paused';
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function startFeed() {
    if (feedStatus === 'closed') {
      // Relance propre si le sondage était fermé
      processed = 0;
      statsProcessed = 0;
      graphProcessed = 0;
      floatProcessed = 0;
      cohort = generateCohort(formatId, participants, noOpenPct);
    } else if (cohort.length === 0 || processed === 0) {
      cohort = generateCohort(formatId, participants, noOpenPct);
      floatProcessed = 0;
    } else if (processed >= cohort.length) {
      cohort = generateCohort(formatId, participants, noOpenPct);
      processed = 0;
      statsProcessed = 0;
      graphProcessed = 0;
      floatProcessed = 0;
    }
    feedStatus = 'running';
    lastFrameTs = 0;
    lastStatsTs = 0;
    lastGraphTs = 0;
    stopLoop();
    rafId = requestAnimationFrame(tick);
  }

  function pauseFeed() {
    stopLoop();
    if (feedStatus === 'running') {
      feedStatus = 'paused';
      statsProcessed = processed;
      graphProcessed = processed;
    }
  }

  function closePoll() {
    stopLoop();
    // Si aucun flux n'a encore été lancé et aucune saisie manuelle, on simule la cohorte entière pour montrer le dossier complet
    if (processed === 0 && manualRows.length === 0) {
      cohort = generateCohort(formatId, participants, noOpenPct);
      processed = cohort.length;
      floatProcessed = cohort.length;
    }
    statsProcessed = processed;
    graphProcessed = processed;
    feedStatus = 'closed';
  }

  function resetSimulation() {
    stopLoop();
    feedStatus = 'idle';
    cohort = [];
    processed = 0;
    statsProcessed = 0;
    graphProcessed = 0;
    floatProcessed = 0;
    selectedNodeId = null;
    onResetAll?.();
  }

  // Si l'utilisateur bouge les sliders alors que le flux est en attente, on régénère à la prochaine ouverture
  function handleParamChange() {
    if (feedStatus === 'idle') {
      cohort = [];
    }
  }

  const activeRowsForStats = $derived.by(() => {
    const simSlice = cohort.slice(0, statsProcessed);
    return manualRows.length > 0 ? [...simSlice, ...manualRows] : simSlice;
  });

  const activeRowsForGraph = $derived.by(() => {
    const simSlice = cohort.slice(0, graphProcessed);
    return manualRows.length > 0 ? [...simSlice, ...manualRows] : simSlice;
  });

  const analysis = $derived(analyseRows(formatId, activeRowsForStats));
  const graphAnalysis = $derived(
    graphProcessed === statsProcessed ? analysis : analyseRows(formatId, activeRowsForGraph)
  );

  // Traduction dynamique du libellé « Salle entière » en EN si besoin
  const graphNodes = $derived(
    graphAnalysis.graph.nodes.map((n) =>
      n.id === 'room:all' ? { ...n, label: t.typeLabels.room } : n
    )
  );
  const graphEdges = $derived(graphAnalysis.graph.edges);

  const legendEntries = $derived([
    { label: t.room.graphLegendTypes, shape: 'hexagon', tone: 'category1' },
    { label: t.room.graphLegendTools, shape: 'circle', tone: 'category2' },
    { label: t.room.graphLegendPractices, shape: 'diamond', tone: 'category7' },
    { label: t.room.graphLegendLevels, shape: 'square', tone: 'category6' },
    { label: t.room.graphLegendCo, dash: 'dashed', weak: true, tone: 'category5' },
  ]);

  const selectedNodeSummary = $derived.by(() => {
    if (!selectedNodeId) return null;
    const node = graphNodes.find((n) => n.id === selectedNodeId);
    if (!node) return null;
    const incident = graphEdges
      .filter((e) => e.source === selectedNodeId || e.target === selectedNodeId)
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 4)
      .map((e) => {
        const otherId = e.source === selectedNodeId ? e.target : e.source;
        const other = graphNodes.find((n) => n.id === otherId);
        return `${other ? other.label : otherId} (${e.relation || e.weight})`;
      });
    return t.room.graphNodeSelected(
      node.label,
      node.rawCount || 0,
      incident.length ? incident.join(' · ') : '—'
    );
  });

  const statusTone = $derived(
    feedStatus === 'running'
      ? 'success'
      : feedStatus === 'closed'
        ? 'info'
        : feedStatus === 'paused'
          ? 'warning'
          : 'neutral'
  );

  const visibleStats = $derived(
    selectedQuestionId === 'all'
      ? analysis.stats
      : analysis.stats.filter((st) => st.id === selectedQuestionId)
  );

  const dossier = $derived(
    feedStatus === 'closed' && analysis.funnel.submitted > 0
      ? buildAgentDossier(formatId, analysis, lang)
      : null
  );

  const TONES = [
    'category1',
    'category2',
    'category3',
    'category4',
    'category5',
    'category6',
    'category7',
    'category8',
  ];

  function buildBarData(st) {
    return st.options.map((o, idx) => {
      const masked = o.n < MIN_CELL;
      const pct = st.n > 0 && !masked ? Math.round((100 * o.n) / st.n) : 0;
      const label = masked ? `${o.short} (${t.room.masked})` : o.short;
      return {
        label,
        value: pct,
        tone: TONES[idx % TONES.length],
      };
    });
  }

  function buildStatColumns() {
    if (analysis.funnel.lowN) {
      return [
        { key: 'option', label: t.room.colOption },
        { key: 'room', label: t.room.colRoom, align: 'right' },
        { key: 'count', label: t.room.colCount, align: 'right' },
      ];
    }
    return [
      { key: 'option', label: t.room.colOption },
      { key: 'room', label: t.room.colRoom, align: 'right' },
      ...TYPES.map((tp) => ({ key: tp, label: t.typeLabels[tp], align: 'right' })),
    ];
  }

  function formatCell(count, denom) {
    if (count < MIN_CELL || denom < MIN_CELL) return t.room.masked;
    const pct = Math.round((100 * count) / denom);
    return lang === 'fr' ? `${pct} %` : `${pct}%`;
  }

  function buildStatRows(st) {
    return st.options.map((o) => {
      const base = {
        option: o[lang] || o.fr,
        room: formatCell(o.n, st.n),
        count: o.n < MIN_CELL ? t.room.masked : String(o.n),
      };
      if (!analysis.funnel.lowN) {
        for (const tp of TYPES) {
          const denom = st.nByType[tp] || 0;
          base[tp] = denom < MIN_TYPE_SIZE ? t.room.masked : formatCell(o.byType[tp] || 0, denom);
        }
      }
      return base;
    });
  }
</script>

<Stack gap={5}>
  <!-- Panneau de contrôle de simulation -->
  <Card>
    <Stack gap={4}>
      <Inline justify="between" align="center" wrap={true} gap={2}>
        <Typography variant="h4" as="h2">{t.room.controlsTitle}</Typography>
        <Inline gap={2} wrap={true}>
          <Badge tone={statusTone}>{t.room.statusLabels[feedStatus]}</Badge>
          {#if manualRows.length > 0}
            <Badge tone="info">{t.room.manualBadge(manualRows.length)}</Badge>
          {/if}
        </Inline>
      </Inline>

      <Grid minItemWidth="240px" gap={4}>
        <Slider
          label={t.room.participantsLabel}
          helperText={t.room.participantsHelper}
          min={20}
          max={1000}
          step={10}
          bind:value={participants}
          disabled={feedStatus === 'running'}
          onchange={handleParamChange}
        />

        <Slider
          label={t.room.noOpenLabel}
          helperText={t.room.noOpenHelper}
          min={8}
          max={15}
          step={1}
          bind:value={noOpenPct}
          valueFormatter={(v) => `${v} %`}
          disabled={feedStatus === 'running'}
          onchange={handleParamChange}
        />

        <Stack gap={2}>
          <Typography variant="body-sm" weight="semibold">{t.room.speedLabel}</Typography>
          <div>
            <ContentSwitcher
              items={speedItems}
              bind:value={speed}
              label={t.room.speedLabel}
              size="md"
            />
          </div>
        </Stack>
      </Grid>

      <Inline justify="between" align="center" wrap={true} gap={2}>
        <Inline gap={2} wrap={true}>
          <Button
            variant="primary"
            type="button"
            disabled={feedStatus === 'running'}
            onclick={startFeed}
          >
            {feedStatus === 'paused' && processed < participants ? t.room.resumeBtn : t.room.startBtn}
          </Button>
          <Button
            variant="secondary"
            type="button"
            disabled={feedStatus !== 'running'}
            onclick={pauseFeed}
          >
            {t.room.pauseBtn}
          </Button>
          <Button
            variant="secondary"
            type="button"
            disabled={feedStatus === 'closed'}
            onclick={closePoll}
          >
            {t.room.closeBtn}
          </Button>
        </Inline>

        <Button variant="danger" type="button" onclick={resetSimulation}>
          {t.room.resetBtn}
        </Button>
      </Inline>

      <ProgressBar
        label={t.room.progressLabel}
        value={processed}
        max={participants}
        showValue={true}
        valueText={`${processed} / ${participants}`}
        tone={feedStatus === 'closed' ? 'success' : 'neutral'}
      />
    </Stack>
  </Card>

  <!-- Compteurs en direct -->
  <Grid minItemWidth="210px" gap={3}>
    <KpiCard
      label={t.room.kpiSubmitted}
      value={analysis.funnel.submitted}
      tone="category1"
      locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
    />
    <KpiCard
      label={t.room.kpiEnrolled}
      value={analysis.funnel.enrolled}
      tone="category2"
      locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
    />
    <KpiCard
      label={t.room.kpiComplete}
      value={`${analysis.funnel.complete} / ${analysis.funnel.partial}`}
      tone="category3"
    />
    <KpiCard
      label={t.room.kpiReturned}
      value={analysis.funnel.returnedWithin30m}
      tone="category4"
      locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
    />
  </Grid>

  {#if analysis.funnel.submitted > 0 && analysis.funnel.lowN}
    <Alert
      tone="info"
      title={t.room.lowNTitle}
      message={t.room.lowNMsg(analysis.funnel.submitted)}
    />
  {/if}

  {#if analysis.funnel.submitted === 0}
    <Card>
      <EmptyState title={t.room.emptyTitle} message={t.room.emptyMsg}>
        {#snippet action()}
          <Button variant="primary" type="button" onclick={startFeed}>
            {t.room.startBtn}
          </Button>
        {/snippet}
      </EmptyState>
    </Card>
  {:else}
    <!-- Dossier de la salle écrit par l'agent (mis en avant dès fermeture) -->
    {#if dossier}
      <Card>
        <Stack gap={4}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Typography variant="h4" as="h3">
              {t.room.dossierTitle} — {fmt.id} · {fmt.name[lang] || fmt.name.fr}
            </Typography>
            <Inline gap={2} wrap={true}>
              <Badge tone="info">{t.room.dossierBadgeService}</Badge>
              <Badge tone="warning">{t.room.dossierBadgeSim}</Badge>
            </Inline>
          </Inline>

          <Divider />

          <Stack gap={2}>
            <Typography variant="h5" as="h4">{t.room.dossierFactsHeading}</Typography>
            <UnorderedList items={dossier.facts} />
          </Stack>

          <Stack gap={2}>
            <Typography variant="h5" as="h4">{t.room.dossierImpactHeading}</Typography>
            <UnorderedList items={dossier.impacts} />
          </Stack>

          <Alert tone="info" title={t.room.dossierDecisionHeading} message={dossier.decision} />

          <Typography variant="caption" tone="secondary">
            {t.room.dossierLimits(
              analysis.funnel.submitted,
              analysis.funnel.complete,
              analysis.funnel.partial,
              analysis.funnel.manualCount
            )}
          </Typography>
        </Stack>
      </Card>
    {:else}
      <Alert tone="info" title={t.room.dossierLockedTitle} message={t.room.dossierLockedMsg}>
        {#snippet actions()}
          <Button variant="secondary" size="sm" type="button" onclick={closePoll}>
            {t.room.closeBtn}
          </Button>
        {/snippet}
      </Alert>
    {/if}

    <!-- Graphe engram en direct -->
    <Card>
      <Stack gap={3}>
        <Stack gap={1}>
          <Typography variant="h4" as="h3">{t.room.graphTitle}</Typography>
          <Typography variant="body-sm" tone="secondary">{t.room.graphSubtitle}</Typography>
        </Stack>

        <div class="poll-graph-wrap">
          <ForceGraph
            nodes={graphNodes}
            edges={graphEdges}
            label={`${t.room.graphTitle} — ${fmt.id}`}
            width={920}
            height={460}
            nodeRadius={7}
            showLabels={true}
            iterations={feedStatus === 'running' ? 60 : 140}
            repulsion={1.0}
            edgeCurve={0.14}
            legend={legendEntries}
            selectedIds={selectedNodeId ? [selectedNodeId] : []}
            onSelect={(id) => (selectedNodeId = selectedNodeId === id ? null : id)}
          />
        </div>

        {#if selectedNodeSummary}
          <Alert tone="info" title={selectedNodeSummary} />
        {/if}
      </Stack>
    </Card>

    <!-- Statistiques par question et par type -->
    <Card>
      <Stack gap={4}>
        <Inline justify="between" align="end" wrap={true} gap={3}>
          <Stack gap={1}>
            <Typography variant="h4" as="h3">{t.room.statsTitle}</Typography>
            <Typography variant="body-sm" tone="secondary">{t.room.statsSubtitle}</Typography>
          </Stack>

          <Select
            label={t.room.statsQuestionFilter}
            bind:value={selectedQuestionId}
          >
            <option value="all">{t.room.statsAllQuestions}</option>
            {#each analysis.stats as st, i}
              <option value={st.id}>{i + 1}. {st.label[lang] || st.label.fr}</option>
            {/each}
          </Select>
        </Inline>

        <Stack gap={4}>
          {#each visibleStats as st (st.id)}
            <Card>
              <Stack gap={3}>
                <Inline justify="between" align="center" wrap={true} gap={2}>
                  <Typography variant="h5" as="h4">{st.label[lang] || st.label.fr}</Typography>
                  <Inline gap={2} wrap={true}>
                    <Tag tone="neutral" size="sm">{t.room.responsesCount(st.n)}</Tag>
                    {#if st.type === 'multi'}
                      <Tag tone="info" size="sm">{t.room.multiTag}</Tag>
                    {/if}
                  </Inline>
                </Inline>

                <div class="poll-chart-wrap">
                  <BarChart
                    data={buildBarData(st)}
                    orientation="horizontal"
                    domain={[0, 100]}
                    width={640}
                    height={Math.max(170, st.options.length * 40 + 44)}
                    label={st.label[lang] || st.label.fr}
                    dataLabels={{ format: (v) => (lang === 'fr' ? `${v} %` : `${v}%`) }}
                  />
                </div>

                <Table
                  columns={buildStatColumns()}
                  rows={buildStatRows(st)}
                />
              </Stack>
            </Card>
          {/each}
        </Stack>
      </Stack>
    </Card>
  {/if}
</Stack>
