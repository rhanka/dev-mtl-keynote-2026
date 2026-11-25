<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import BarChart from 'ds/BarChart.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import Divider from 'ds/Divider.svelte';
  import DonutChart from 'ds/DonutChart.svelte';
  import EmptyState from 'ds/EmptyState.svelte';
  import ForceGraph from 'ds/ForceGraph.svelte';
  import Grid from 'ds/Grid.svelte';
  import HeatmapChart from 'ds/HeatmapChart.svelte';
  import Inline from 'ds/Inline.svelte';
  import KpiCard from 'ds/KpiCard.svelte';
  import LollipopChart from 'ds/LollipopChart.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import Select from 'ds/Select.svelte';
  import Slider from 'ds/Slider.svelte';
  import Stack from 'ds/Stack.svelte';
  import StackedBarChart from 'ds/StackedBarChart.svelte';
  import Table from 'ds/Table.svelte';
  import Tag from 'ds/Tag.svelte';
  import TreemapChart from 'ds/TreemapChart.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';
  import WaffleChart from 'ds/WaffleChart.svelte';

  import {
    callAdmin,
    connectPollStream,
    fetchGraph,
    fetchResults,
  } from './api-client.js';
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
    mode = 'simulation',
    apiBase = '',
    me = null,
    manualRows = [],
    onResetAll,
    onLiveFormatChange,
  } = $props();

  const isLive = $derived(mode === 'live' && Boolean(apiBase));

  // État live (SSE + contrôles admin)
  let liveResults = $state(null);
  let liveGraph = $state(null);
  let liveStreamOk = $state(false);
  let liveAdminNotice = $state('');
  let liveAdminError = $state('');

  $effect(() => {
    if (!isLive) {
      liveResults = null;
      liveGraph = null;
      liveStreamOk = false;
      return;
    }
    let active = true;
    (async () => {
      try {
        const [r, g] = await Promise.all([fetchResults(apiBase), fetchGraph(apiBase)]);
        if (!active) return;
        liveResults = r;
        liveGraph = g;
        if (r?.format?.id) onLiveFormatChange?.(r.format.id);
      } catch (e) {
        if (active) liveAdminError = e instanceof Error ? e.message : String(e);
      }
    })();

    const disconnect = connectPollStream(apiBase, {
      onOpen: () => {
        if (active) liveStreamOk = true;
      },
      onSnapshot: (snap) => {
        if (!active) return;
        liveStreamOk = true;
        if (snap.results) {
          liveResults = snap.results;
          if (snap.results.format?.id) onLiveFormatChange?.(snap.results.format.id);
        }
        if (snap.graph) liveGraph = snap.graph;
      },
      onError: () => {
        if (active) liveStreamOk = false;
      },
    });

    return () => {
      active = false;
      disconnect();
    };
  });

  async function runAdmin(action, body) {
    liveAdminError = '';
    liveAdminNotice = '';
    try {
      await callAdmin(apiBase, action, body);
      if (action === 'purge') liveAdminNotice = t.livePurgedOk;
    } catch (e) {
      liveAdminError = e instanceof Error ? e.message : String(e);
    }
  }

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

  const simAnalysis = $derived(analyseRows(formatId, activeRowsForStats));
  const simGraphAnalysis = $derived(
    graphProcessed === statsProcessed ? simAnalysis : analyseRows(formatId, activeRowsForGraph)
  );

  const emptyLiveAnalysis = $derived({
    id: formatId,
    funnel: { enrolled: 0, returnedWithin30m: 0, submitted: 0, complete: 0, partial: 0, manualCount: 0, lowN: true },
    stats: [],
    graph: { nodes: [], edges: [] },
  });

  const analysis = $derived(
    isLive
      ? liveResults
        ? {
            id: liveResults.format?.id || formatId,
            funnel: { ...liveResults.funnel, manualCount: 0 },
            stats: liveResults.stats || [],
            graph: liveGraph || { nodes: [], edges: [] },
          }
        : emptyLiveAnalysis
      : simAnalysis
  );

  const effectiveStatus = $derived(
    isLive ? (liveResults?.status === 'closed' ? 'closed' : 'running') : feedStatus
  );

  // Traduction dynamique du libellé « Salle entière » en EN si besoin
  const graphNodes = $derived(
    (isLive ? liveGraph?.nodes || [] : simGraphAnalysis.graph.nodes).map((n) =>
      n.id === 'room:all' ? { ...n, label: t.typeLabels.room } : n
    )
  );
  const graphEdges = $derived(isLive ? liveGraph?.edges || [] : simGraphAnalysis.graph.edges);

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
    effectiveStatus === 'running'
      ? 'success'
      : effectiveStatus === 'closed'
        ? 'info'
        : effectiveStatus === 'paused'
          ? 'warning'
          : 'neutral'
  );

  const visibleStats = $derived(
    selectedQuestionId === 'all'
      ? analysis.stats
      : analysis.stats.filter((st) => st.id === selectedQuestionId)
  );

  const dossier = $derived(
    effectiveStatus === 'closed' && analysis.funnel.submitted > 0
      ? buildAgentDossier(analysis.id || formatId, analysis, lang)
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

  // Évite category1 sur LollipopChart afin que l'étiquette de valeur au-dessus du point reste foncée sur fond clair.
  const LOLLIPOP_TONES = [
    'category2',
    'category3',
    'category4',
    'category5',
    'category6',
    'category7',
    'category8',
  ];

  // Libellés courts (<= 9 car.) pour les axes afin d'éviter toute troncature dans les SVG.
  // Le libellé complet reste dans la légende, l'infobulle et le tableau juste dessous.
  const AXIS_SHORT = {
    manuf: { fr: 'Manuf.', en: 'Manuf.' },
    services: { fr: 'Services', en: 'Services' },
    pme: { fr: 'PME', en: 'SME' },
    startup: { fr: 'Startup', en: 'Startup' },
    autre: { fr: 'Autre', en: 'Other' },
    claude: { fr: 'Claude', en: 'Claude' },
    codex: { fr: 'Codex', en: 'Codex' },
    muse: { fr: 'Muse', en: 'Muse' },
    agy: { fr: 'Antigrav.', en: 'Antigrav.' },
    opencode: { fr: 'OpenCode', en: 'OpenCode' },
    kimi: { fr: 'Kimi', en: 'Kimi' },
    glm: { fr: 'GLM', en: 'GLM' },
    vibe: { fr: 'Vibe', en: 'Vibe' },
    ide: { fr: 'IDE', en: 'IDE' },
    aucun: { fr: 'Aucun', en: 'None' },
    chatgpt: { fr: 'ChatGPT', en: 'ChatGPT' },
    copilot: { fr: 'Copilot', en: 'Copilot' },
    gemini: { fr: 'Gemini', en: 'Gemini' },
    lechat: { fr: 'Le Chat', en: 'Le Chat' },
    aucune: { fr: 'Aucune', en: 'None' },
    r_manual: { fr: 'Manuel', en: 'Manual' },
    r_queue: { fr: 'File +', en: 'Queue +' },
    r_tests: { fr: 'Tests +', en: 'Tests +' },
    r_ai: { fr: 'Agent', en: 'Agent' },
    r_na: { fr: 'Peu IA', en: 'Low AI' },
    fourni: { fr: 'Fourni', en: 'Provided' },
    tolere: { fr: 'Toléré', en: 'Tolerated' },
    nondecl: { fr: 'Non décl.', en: 'Undecl.' },
    interdit: { fr: 'Interdit', en: 'Banned' },
    ctx_prompt: { fr: 'Chat', en: 'Chat' },
    ctx_rules: { fr: 'Règles', en: 'Rules' },
    ctx_docs: { fr: 'RAG', en: 'RAG' },
    ctx_graph: { fr: 'Graphe', en: 'Graph' },
    ctx_none: { fr: 'Aucun', en: 'None' },
    sp_chat: { fr: 'Chat', en: 'Chat' },
    sp_plan: { fr: 'Plan', en: 'Plan' },
    sp_spec: { fr: 'Spec', en: 'Spec' },
    sp_none: { fr: 'Aucun', en: 'None' },
    q_week: { fr: 'Semaine', en: 'Week' },
    q_month: { fr: 'Mois', en: 'Month' },
    q_never: { fr: 'Jamais', en: 'Never' },
    q_nsp: { fr: 'N/A', en: 'N/A' },
    none: { fr: 'Aucune', en: 'None' },
    files: { fr: 'Fichiers', en: 'Files' },
    vector: { fr: 'RAG', en: 'RAG' },
    graph: { fr: 'Graphe', en: 'Graph' },
    nsp: { fr: 'NSP', en: 'N/A' },
    securite: { fr: 'Sécurité', en: 'Security' },
    qualite: { fr: 'Qualité', en: 'Quality' },
    connaissance: { fr: 'Savoir', en: 'Domain' },
    gouvernance: { fr: 'Gouv.', en: 'Gov.' },
    cout: { fr: 'Coût', en: 'Cost' },
    competences: { fr: 'Méthode', en: 'Skills' },
    hd_often: { fr: 'Souvent', en: 'Often' },
    hd_sometimes: { fr: 'Parfois', en: 'Sometimes' },
    hd_rarely: { fr: 'Rarement', en: 'Rarely' },
    hd_na: { fr: 'N/A', en: 'N/A' },
    rs_code: { fr: 'Code', en: 'Code' },
    rs_review: { fr: 'Revue', en: 'Review' },
    rs_spec: { fr: 'Specs', en: 'Specs' },
    rs_decide: { fr: 'Décider', en: 'Decide' },
    rs_same: { fr: 'Stable', en: 'Same' },
  };

  function axisShortLabel(o) {
    const mapped = AXIS_SHORT[o.id];
    if (mapped) return mapped[lang] || mapped.fr;
    const raw = o.short || o.id;
    return raw.length <= 9 ? raw : `${raw.slice(0, 8)}…`;
  }

  function optionPct(st, o) {
    if (o.masked === true || typeof o.n !== 'number' || o.n < MIN_CELL || st.n < MIN_CELL) return null;
    return typeof o.pct === 'number' ? o.pct : Math.round((100 * o.n) / st.n);
  }

  function typeCellPct(st, o, tp) {
    if (analysis.funnel.lowN || !o.byType) return null;
    const cell = o.byType[tp];
    if (cell && typeof cell === 'object') {
      return cell.masked || typeof cell.pct !== 'number' ? null : cell.pct;
    }
    const denom = st.nByType ? st.nByType[tp] : null;
    if (typeof cell !== 'number' || typeof denom !== 'number' || cell < MIN_CELL || denom < MIN_TYPE_SIZE) {
      return null;
    }
    return Math.round((100 * cell) / denom);
  }

  function hasUnmaskedData(st) {
    return st.options.some((o) => optionPct(st, o) !== null);
  }

  function chartKindFor(st) {
    if (st.theme === 'company_type') return 'donut';
    if (st.type === 'multi') return 'lollipop';
    if (st.type === 'scale' || st.theme === 'autonomy') return 'stacked';
    if (
      (st.theme === 'agent_memory' || st.theme === 'blocker' || st.theme === 'review') &&
      !analysis.funnel.lowN
    ) {
      return 'heatmap';
    }
    if (
      st.theme === 'hidden_decision' ||
      st.theme === 'governance' ||
      st.theme === 'dormant_agents' ||
      st.theme === 'decision_trace'
    ) {
      return 'waffle';
    }
    if (st.theme === 'role_shift' || st.theme === 'org_intent') return 'treemap';
    return 'bar';
  }

  function buildDonutData(st) {
    return st.options
      .map((o, idx) => {
        const pct = optionPct(st, o);
        if (pct === null) return null;
        return {
          id: o.id,
          label: o.short,
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
  }

  function buildLollipopData(st) {
    return st.options
      .map((o, idx) => {
        const pct = optionPct(st, o);
        if (pct === null) return null;
        return {
          label: axisShortLabel(o),
          value: pct,
          tone: LOLLIPOP_TONES[idx % LOLLIPOP_TONES.length],
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value);
  }

  function buildStackedData(st) {
    const groups = [];
    const roomSegs = st.options.map((o, idx) => ({
      label: o.short,
      value: optionPct(st, o) ?? 0,
      tone: TONES[idx % TONES.length],
    }));
    if (roomSegs.some((s) => s.value > 0)) {
      groups.push({ label: lang === 'fr' ? 'Salle' : 'Room', segments: roomSegs });
    }
    if (!analysis.funnel.lowN) {
      for (const tp of TYPES) {
        const denom = st.nByType ? st.nByType[tp] : null;
        if (typeof denom !== 'number' || denom < MIN_TYPE_SIZE) continue;
        const segs = st.options.map((o, idx) => ({
          label: o.short,
          value: typeCellPct(st, o, tp) ?? 0,
          tone: TONES[idx % TONES.length],
        }));
        if (segs.some((s) => s.value > 0)) {
          groups.push({ label: t.typeLabels[tp], segments: segs });
        }
      }
    }
    return groups;
  }

  function buildHeatmapData(st) {
    const cells = [];
    for (const o of st.options) {
      const y = axisShortLabel(o);
      for (const tp of TYPES) {
        const pct = typeCellPct(st, o, tp);
        if (pct === null) continue;
        cells.push({ x: t.typeLabels[tp], y, value: pct });
      }
    }
    return cells;
  }

  function buildWaffleData(st) {
    return st.options
      .map((o, idx) => {
        const pct = optionPct(st, o);
        if (pct === null) return null;
        return {
          label: o.short,
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
  }

  function buildTreemapData(st) {
    return st.options
      .map((o, idx) => {
        const pct = optionPct(st, o);
        if (pct === null) return null;
        return {
          label: o.short,
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
  }

  function buildVerticalBarData(st) {
    return st.options.map((o, idx) => {
      const pct = optionPct(st, o);
      return {
        label: axisShortLabel(o),
        value: pct ?? 0,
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
    if (typeof count !== 'number' || typeof denom !== 'number' || count < MIN_CELL || denom < MIN_CELL) {
      return t.room.masked;
    }
    const pct = Math.round((100 * count) / denom);
    return lang === 'fr' ? `${pct} %` : `${pct}%`;
  }

  function formatTypeCell(cell, denom) {
    if (cell && typeof cell === 'object') {
      if (cell.masked || typeof cell.pct !== 'number') return t.room.masked;
      return lang === 'fr' ? `${cell.pct} %` : `${cell.pct}%`;
    }
    if (typeof denom !== 'number' || denom < MIN_TYPE_SIZE) return t.room.masked;
    return formatCell(cell, denom);
  }

  function buildStatRows(st) {
    return st.options.map((o) => {
      const masked = o.masked === true || typeof o.n !== 'number' || o.n < MIN_CELL;
      const base = {
        option: o[lang] || o.fr,
        room: masked
          ? t.room.masked
          : typeof o.pct === 'number'
            ? lang === 'fr'
              ? `${o.pct} %`
              : `${o.pct}%`
            : formatCell(o.n, st.n),
        count: masked ? t.room.masked : String(o.n),
      };
      if (!analysis.funnel.lowN) {
        for (const tp of TYPES) {
          const denom = st.nByType ? st.nByType[tp] : null;
          base[tp] = o.byType ? formatTypeCell(o.byType[tp], denom) : t.room.masked;
        }
      }
      return base;
    });
  }
</script>

<Stack gap={5}>
  <!-- Panneau de contrôle : live (admin/statut SSE) ou simulation -->
  {#if isLive}
    <Card>
      <Stack gap={3}>
        <Inline justify="between" align="center" wrap={true} gap={2}>
          <Typography variant="h4" as="h2">{t.liveAdminTitle}</Typography>
          <Inline gap={2} wrap={true}>
            <Badge tone={statusTone}>{t.room.statusLabels[effectiveStatus]}</Badge>
            <Badge tone={liveStreamOk ? 'success' : 'warning'}>
              {liveStreamOk ? t.liveStreamConnected : t.liveStreamReconnecting}
            </Badge>
          </Inline>
        </Inline>

        {#if liveAdminError}
          <Alert tone="error" title={liveAdminError} />
        {/if}
        {#if liveAdminNotice}
          <Alert tone="success" title={liveAdminNotice} />
        {/if}

        {#if me?.admin}
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Inline gap={2} wrap={true}>
              <Button variant="primary" type="button" onclick={() => runAdmin('open')}>
                {t.liveAdminOpen}
              </Button>
              <Button variant="secondary" type="button" onclick={() => runAdmin('close')}>
                {t.liveAdminClose}
              </Button>
              <Button variant="secondary" type="button" onclick={() => runAdmin('purge')}>
                {t.liveAdminPurge}
              </Button>
            </Inline>
            <Button variant="danger" type="button" onclick={() => runAdmin('reset')}>
              {t.liveAdminReset}
            </Button>
          </Inline>
        {/if}
      </Stack>
    </Card>
  {:else}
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
  {/if}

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
          {#if !isLive}
            <Button variant="primary" type="button" onclick={startFeed}>
              {t.room.startBtn}
            </Button>
          {/if}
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
              {#if !isLive}
                <Badge tone="warning">{t.room.dossierBadgeSim}</Badge>
              {/if}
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
          {#if !isLive}
            <Button variant="secondary" size="sm" type="button" onclick={closePoll}>
              {t.room.closeBtn}
            </Button>
          {:else if me?.admin}
            <Button variant="secondary" size="sm" type="button" onclick={() => runAdmin('close')}>
              {t.liveAdminClose}
            </Button>
          {/if}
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

                {#if !hasUnmaskedData(st)}
                  <Alert tone="info" title={t.room.allMaskedNote} />
                {:else}
                  {@const kind = chartKindFor(st)}
                  {#if kind === 'donut'}
                    {@const donutItems = buildDonutData(st)}
                    <div class="poll-chart-compact">
                      <div class="poll-donut-box">
                        <DonutChart
                          data={donutItems}
                          size={220}
                          thickness={40}
                          centerLabel={String(st.n)}
                          label={st.label[lang] || st.label.fr}
                          dataLabels={{ format: (v) => `${v}%` }}
                        />
                      </div>
                      <ul class="poll-donut-legend" aria-hidden="true">
                        {#each donutItems as item (item.id)}
                          <li>
                            <span class="poll-legend-swatch poll-legend-swatch--{item.tone}"></span>
                            <span>{item.label}</span>
                            <span class="poll-legend-pct">{lang === 'fr' ? `${item.value} %` : `${item.value}%`}</span>
                          </li>
                        {/each}
                      </ul>
                    </div>
                  {:else if kind === 'lollipop'}
                    <div class="poll-chart-wrap">
                      <LollipopChart
                        data={buildLollipopData(st)}
                        orientation="vertical"
                        domain={[0, 100]}
                        width={700}
                        height={250}
                        label={st.label[lang] || st.label.fr}
                      />
                    </div>
                  {:else if kind === 'stacked'}
                    <div class="poll-chart-wrap">
                      <StackedBarChart
                        data={buildStackedData(st)}
                        width={680}
                        height={280}
                        showLegend={true}
                        label={st.label[lang] || st.label.fr}
                        dataLabels={{ format: (v) => `${v}%` }}
                      />
                    </div>
                  {:else if kind === 'heatmap'}
                    {@const heatCells = buildHeatmapData(st)}
                    {#if heatCells.length > 0}
                      <div class="poll-chart-wrap">
                        <HeatmapChart
                          data={heatCells}
                          scale="sequential"
                          legend={true}
                          width={640}
                          height={Math.max(210, st.options.length * 38 + 72)}
                          label={st.label[lang] || st.label.fr}
                        />
                      </div>
                    {:else}
                      <div class="poll-chart-wrap">
                        <BarChart
                          data={buildVerticalBarData(st)}
                          orientation="vertical"
                          domain={[0, 100]}
                          width={640}
                          height={240}
                          label={st.label[lang] || st.label.fr}
                          dataLabels={{ format: (v) => (lang === 'fr' ? `${v} %` : `${v}%`) }}
                        />
                      </div>
                    {/if}
                  {:else if kind === 'waffle'}
                    <div class="poll-waffle-box">
                      <WaffleChart
                        data={buildWaffleData(st)}
                        totalCells={100}
                        columns={10}
                        size={200}
                        label={st.label[lang] || st.label.fr}
                      />
                    </div>
                  {:else if kind === 'treemap'}
                    <div class="poll-chart-wrap">
                      <TreemapChart
                        data={buildTreemapData(st)}
                        showLabels={true}
                        legend={true}
                        width={640}
                        height={230}
                        label={st.label[lang] || st.label.fr}
                      />
                    </div>
                  {:else}
                    <div class="poll-chart-wrap">
                      <BarChart
                        data={buildVerticalBarData(st)}
                        orientation="vertical"
                        domain={[0, 100]}
                        width={640}
                        height={240}
                        label={st.label[lang] || st.label.fr}
                        dataLabels={{ format: (v) => (lang === 'fr' ? `${v} %` : `${v}%`) }}
                      />
                    </div>
                  {/if}
                {/if}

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
