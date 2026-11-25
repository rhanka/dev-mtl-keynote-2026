<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import BarChart from 'ds/BarChart.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import Collapsible from 'ds/Collapsible.svelte';
  import ContentSwitcher from 'ds/ContentSwitcher.svelte';
  import DivergentBarChart from 'ds/DivergentBarChart.svelte';
  import Divider from 'ds/Divider.svelte';
  import DonutChart from 'ds/DonutChart.svelte';
  import DumbbellChart from 'ds/DumbbellChart.svelte';
  import EmptyState from 'ds/EmptyState.svelte';
  import ForceGraph from 'ds/ForceGraph.svelte';
  import Grid from 'ds/Grid.svelte';
  import HeatmapChart from 'ds/HeatmapChart.svelte';
  import Inline from 'ds/Inline.svelte';
  import KpiCard from 'ds/KpiCard.svelte';
  import LollipopChart from 'ds/LollipopChart.svelte';
  import ProgressBar from 'ds/ProgressBar.svelte';
  import SankeyChart from 'ds/SankeyChart.svelte';
  import Select from 'ds/Select.svelte';
  import Slider from 'ds/Slider.svelte';
  import Stack from 'ds/Stack.svelte';
  import StackedBarChart from 'ds/StackedBarChart.svelte';
  import Table from 'ds/Table.svelte';
  import Tabs from 'ds/Tabs.svelte';
  import Tag from 'ds/Tag.svelte';
  import Toggletip from 'ds/Toggletip.svelte';
  import Typography from 'ds/Typography.svelte';
  import UnorderedList from 'ds/UnorderedList.svelte';
  import WaffleChart from 'ds/WaffleChart.svelte';

  import {
    callAdmin,
    connectPollStream,
    fetchAnalysis,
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
    getQuestionnaire,
    getThemes,
  } from './sim-engine.js';

  let {
    lang = 'fr',
    mode = 'simulation',
    surface = 'demo',
    apiBase = '',
    me = null,
    manualRows = [],
    onResetAll,
  } = $props();

  const isLive = $derived(mode === 'live' && Boolean(apiBase));
  const t = $derived(UI[lang] || UI.fr);
  const questionnaire = $derived(getQuestionnaire());
  const themes = $derived(getThemes());

  // État live (SSE + contrôles admin)
  let liveResults = $state(null);
  let liveGraph = $state(null);
  let liveAnalysis = $state(null);
  let liveStreamOk = $state(false);
  let liveAdminNotice = $state('');
  let liveAdminError = $state('');

  $effect(() => {
    if (!isLive) {
      liveResults = null;
      liveGraph = null;
      liveAnalysis = null;
      liveStreamOk = false;
      return;
    }
    let active = true;
    (async () => {
      try {
        const [r, g, a] = await Promise.all([
          fetchResults(apiBase),
          fetchGraph(apiBase),
          fetchAnalysis(apiBase).catch(() => ({ analysis: null })),
        ]);
        if (!active) return;
        liveResults = r;
        liveGraph = g;
        liveAnalysis = a?.analysis || null;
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
        if (snap.results) liveResults = snap.results;
        if (snap.graph) liveGraph = snap.graph;
        if ('analysis' in snap) liveAnalysis = snap.analysis || null;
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

  // Paramètres de simulation v2
  let participants = $state(ASSUMPTIONS.defaultOpeners);
  let noOpenPct = $state(ASSUMPTIONS.defaultNoOpenPct);
  let deepPct = $state(ASSUMPTIONS.defaultDeepPct);
  let personalSharePct = $state(ASSUMPTIONS.defaultPersonalSharePct);
  let speed = $state('5');

  // État du flux : 'idle' | 'running' | 'paused' | 'closed'
  let feedStatus = $state('idle');
  let cohort = $state([]);
  let processed = $state(0);
  let graphProcessed = $state(0);
  let statsProcessed = $state(0);
  let selectedNodeId = $state(null);
  let selectedScope = $state('all'); // 'all' (Comparé) | 'enterprise' | 'personal'
  let selectedSector = $state('all');
  let selectedTheme = $state('core'); // 'core' | themeId | 'all'
  let selectedQuestionId = $state('all');
  let statsMode = $state('sector');
  let statsTabsKey = $state(0);
  let graphView = $state('sankey');
  let simAnalysisAt = $state('');

  let rafId = 0;
  let lastFrameTs = 0;
  let lastStatsTs = 0;
  let lastGraphTs = 0;
  let floatProcessed = 0;

  const speedItems = [
    { value: '1', label: '×1' },
    { value: '5', label: '×5' },
    { value: '20', label: '×20' },
  ];

  $effect(() => {
    return () => stopLoop();
  });

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tick(ts) {
    if (feedStatus !== 'running') return;
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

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
    if (feedStatus === 'closed' || cohort.length === 0 || processed === 0 || processed >= cohort.length) {
      processed = 0;
      statsProcessed = 0;
      graphProcessed = 0;
      floatProcessed = 0;
      cohort = generateCohort(participants, noOpenPct, deepPct, personalSharePct);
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
    if (processed === 0 && manualRows.length === 0) {
      cohort = generateCohort(participants, noOpenPct, deepPct, personalSharePct);
      processed = cohort.length;
      floatProcessed = cohort.length;
    }
    statsProcessed = processed;
    graphProcessed = processed;
    simAnalysisAt = new Date().toISOString();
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
    simAnalysisAt = '';
    selectedNodeId = null;
    selectedScope = 'all';
    selectedSector = 'all';
    selectedTheme = 'core';
    selectedQuestionId = 'all';
    statsMode = 'sector';
    statsTabsKey += 1;
    onResetAll?.();
  }

  function handleParamChange() {
    if (feedStatus === 'idle') cohort = [];
  }

  const activeRowsForStats = $derived.by(() => {
    const simSlice = cohort.slice(0, statsProcessed);
    return manualRows.length > 0 ? [...simSlice, ...manualRows] : simSlice;
  });

  const activeRowsForGraph = $derived.by(() => {
    const simSlice = cohort.slice(0, graphProcessed);
    return manualRows.length > 0 ? [...simSlice, ...manualRows] : simSlice;
  });

  const simAnalysis = $derived(analyseRows(activeRowsForStats));
  const simGraphAnalysis = $derived(
    graphProcessed === statsProcessed ? simAnalysis : analyseRows(activeRowsForGraph)
  );

  const emptyLiveAnalysis = {
    id: 'v2',
    funnel: {
      enrolled: 0,
      returnedWithin30m: 0,
      submitted: 0,
      complete: 0,
      partial: 0,
      manualCount: 0,
      lowN: true,
      byScope: { enterprise: 0, personal: 0, both: 0 },
      byDepth: { fast: 0, deep: 0 },
      openFeedbackCount: null,
    },
    stats: [],
    graph: { nodes: [], edges: [] },
  };

  const analysis = $derived(
    isLive
      ? liveResults
        ? {
            id: liveResults.format?.id || 'v2',
            funnel: {
              ...emptyLiveAnalysis.funnel,
              ...liveResults.funnel,
              manualCount: 0,
            },
            stats: liveResults.stats || [],
            graph: liveGraph || { nodes: [], edges: [] },
          }
        : emptyLiveAnalysis
      : simAnalysis
  );

  const effectiveStatus = $derived(
    isLive ? (liveResults?.status === 'closed' ? 'closed' : 'running') : feedStatus
  );

  // Effectifs entreprise par secteur (strictement couche entreprise, jamais perso seul)
  const sectorCounts = $derived.by(() => {
    const stRef = analysis.stats.find((s) => s.contextual) || analysis.stats[0];
    const counts = {};
    for (const tp of TYPES) {
      const fromDenom = stRef?.nByType?.[tp];
      counts[tp] = typeof fromDenom === 'number' ? fromDenom : null;
    }
    return counts;
  });

  function isSectorDisabled(tp) {
    if (analysis.funnel.lowN || selectedScope === 'personal') return true;
    const cnt = sectorCounts[tp];
    return typeof cnt !== 'number' || cnt < MIN_TYPE_SIZE;
  }

  $effect(() => {
    if (selectedSector !== 'all' && isSectorDisabled(selectedSector)) {
      selectedSector = 'all';
    }
    if (analysis.funnel.lowN && statsMode === 'compare') {
      statsMode = 'sector';
      statsTabsKey += 1;
    }
  });

  const scopeSwitcherItems = $derived([
    { value: 'all', label: t.room.scopeAll },
    { value: 'enterprise', label: t.room.scopeEnterprise },
    { value: 'personal', label: t.room.scopePersonal },
  ]);

  const sectorSwitcherItems = $derived([
    { value: 'all', label: t.typeLabels.room, disabled: false },
    ...TYPES.map((tp) => {
      const cnt = sectorCounts[tp];
      const disabled = isSectorDisabled(tp);
      let label = t.typeLabels[tp];
      if (!analysis.funnel.lowN && selectedScope !== 'personal' && disabled) {
        label = cnt === null || cnt < MIN_CELL ? `${label} (<5)` : `${label} (<${MIN_TYPE_SIZE})`;
      }
      return { value: tp, label, disabled };
    }),
  ]);

  // Thèmes disponibles (affichés si au moins une question du thème atteint n >= 5)
  const themeCounts = $derived.by(() => {
    const counts = {};
    for (const th of themes) {
      const qs = analysis.stats.filter((s) => s.deepTheme === th.id);
      counts[th.id] = qs.reduce((mx, s) => Math.max(mx, s.n || 0), 0);
    }
    return counts;
  });

  const themeSwitcherItems = $derived([
    { value: 'core', label: t.room.themeCore, disabled: false },
    ...themes.map((th) => ({
      value: th.id,
      label: th.shortLabel?.[lang] || th.shortLabel?.fr || th.id,
      disabled: (themeCounts[th.id] || 0) < MIN_CELL,
    })),
  ]);

  $effect(() => {
    if (selectedTheme !== 'core' && (themeCounts[selectedTheme] || 0) < MIN_CELL) {
      selectedTheme = 'core';
      selectedQuestionId = 'all';
    }
  });

  const activeSectorCount = $derived(
    selectedScope === 'personal'
      ? (analysis.funnel.byScope?.personal || 0) + (analysis.funnel.byScope?.both || 0)
      : selectedSector === 'all'
        ? analysis.funnel.submitted
        : (sectorCounts[selectedSector] ?? 0)
  );

  const activeSectorLabel = $derived(
    selectedScope === 'personal'
      ? t.typeLabels.personal
      : selectedSector === 'all'
        ? selectedScope === 'enterprise'
          ? t.room.scopeEnterprise
          : t.typeLabels.room
        : t.typeLabels[selectedSector]
  );

  const activeSectorShare = $derived(
    selectedSector !== 'all' && selectedScope !== 'personal' && analysis.funnel.submitted > 0
      ? Math.round((100 * activeSectorCount) / analysis.funnel.submitted)
      : null
  );

  // ---------- Graphe deux couches (Entreprise + Perso) ----------
  const rawGraphNodes = $derived(
    (isLive ? liveGraph?.nodes || [] : simGraphAnalysis.graph.nodes).map((n) =>
      n.id === 'room:all'
        ? { ...n, label: t.typeLabels.room }
        : n.id === 'scope:personal'
          ? { ...n, label: t.typeLabels.personal }
          : n.id === 'scope:enterprise'
            ? { ...n, label: t.room.scopeEnterprise }
            : n
    )
  );
  const rawGraphEdges = $derived(isLive ? liveGraph?.edges || [] : simGraphAnalysis.graph.edges);

  const TYPE_TONES = {
    manuf: 'category1',
    services: 'category2',
    pme: 'category3',
    startup: 'category4',
    autre: 'category5',
  };

  const FAMILY_ORDER = { tools: 0, levels: 1, practices: 2, career: 3 };
  const FAMILY_TONE = {
    company_type: 'category1',
    personal_root: 'category8',
    tools: 'category2',
    levels: 'category3',
    practices: 'category5',
    career: 'category6',
  };

  const bipartiteModel = $derived.by(() => {
    const nodeById = new Map(rawGraphNodes.map((n) => [n.id, n]));
    let links = rawGraphEdges.filter((e) => e.kind === 'answers' && typeof e.weight === 'number' && e.weight >= MIN_CELL);

    // Filtrer par couche (Comparé / Entreprise / Perso)
    if (selectedScope === 'enterprise') {
      links = links.filter((e) => e.scope !== 'personal' && e.source !== 'scope:personal');
    } else if (selectedScope === 'personal') {
      links = links.filter((e) => e.scope === 'personal' || e.source === 'scope:personal');
    }

    // Filtrer par secteur (couche entreprise uniquement)
    if (selectedSector !== 'all' && selectedScope !== 'personal') {
      const sectorNodeId = `type:${selectedSector}`;
      links = links.filter((e) => e.source === sectorNodeId || (selectedScope === 'all' && e.source === 'scope:personal'));
    }

    // Filtrer par thème affiché
    links = links.filter((e) => {
      const tgt = nodeById.get(e.target);
      if (!tgt) return false;
      if (selectedTheme === 'core') return tgt.tier === 'core' || !tgt.deepTheme;
      return tgt.deepTheme === selectedTheme;
    });

    const targetWeight = new Map();
    for (const e of links) {
      targetWeight.set(e.target, (targetWeight.get(e.target) || 0) + e.weight);
    }
    const sortedTargetIds = [...targetWeight.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    const keptTargetSet = new Set(sortedTargetIds.slice(0, 12));

    const keptLinks = links.filter((e) => keptTargetSet.has(e.target));
    const activeSources = new Set(keptLinks.map((e) => e.source));

    const leftNodes = [];
    for (const n of rawGraphNodes) {
      if ((n.kind === 'company_type' || n.kind === 'personal_root') && activeSources.has(n.id)) {
        const tp = n.id.startsWith('type:') ? n.id.slice(5) : null;
        leftNodes.push({
          id: n.id,
          label: tp ? t.typeLabels[tp] : n.label,
          group: n.kind,
          tone: n.kind === 'personal_root' ? 'category8' : (tp ? TYPE_TONES[tp] : 'category1'),
          rawCount: n.rawCount || 0,
        });
      }
    }

    const rightNodes = [...keptTargetSet]
      .map((id) => {
        const n = nodeById.get(id);
        if (!n) return null;
        const family = n.group && FAMILY_ORDER[n.group] !== undefined ? n.group : 'practices';
        return {
          id,
          label: n.label,
          group: family,
          tone: FAMILY_TONE[family] || 'category5',
          rawCount: n.rawCount || targetWeight.get(id) || 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const fa = FAMILY_ORDER[a.group] ?? 9;
        const fb = FAMILY_ORDER[b.group] ?? 9;
        if (fa !== fb) return fa - fb;
        return b.rawCount - a.rawCount;
      });

    return { leftNodes, rightNodes, links: keptLinks };
  });

  const sankeyData = $derived.by(() => {
    const nodes = [
      ...bipartiteModel.leftNodes.map((n) => ({ id: n.id, label: n.label, tone: n.tone })),
      ...bipartiteModel.rightNodes.map((n) => ({ id: n.id, label: n.label, tone: n.tone })),
    ];
    const links = bipartiteModel.links.map((e) => {
      const src = bipartiteModel.leftNodes.find((n) => n.id === e.source);
      return {
        source: e.source,
        target: e.target,
        value: e.weight,
        tone: src?.tone || 'category1',
      };
    });
    const height = Math.max(340, bipartiteModel.rightNodes.length * 38 + 44);
    return { nodes, links, height };
  });

  const structuredForceData = $derived.by(() => {
    const left = bipartiteModel.leftNodes;
    const right = bipartiteModel.rightNodes;
    const links = bipartiteModel.links;

    const rowStep = 36;
    const familyGap = 16;
    let cursorY = 36;
    let prevFamily = null;
    const positionedRight = right.map((n) => {
      if (prevFamily !== null && n.group !== prevFamily) cursorY += familyGap;
      prevFamily = n.group;
      const y = cursorY;
      cursorY += rowStep;
      return { ...n, fx: 700, fy: y };
    });

    const totalH = Math.max(340, cursorY + 20);
    const maxCount = Math.max(1, ...left.map((n) => n.rawCount), ...right.map((n) => n.rawCount));
    const maxEdgeW = Math.max(1, ...links.map((e) => e.weight));

    const positionedLeft = left.map((n, idx) => {
      const span = totalH - 80;
      const y = left.length === 1 ? totalH / 2 : 40 + (idx * span) / (left.length - 1);
      return { ...n, fx: 80, fy: Math.round(y) };
    });

    const nodes = [...positionedLeft, ...positionedRight].map((n) => ({
      id: n.id,
      label: n.label,
      group: n.group,
      tone: n.tone,
      shape: 'circle',
      weight: Number((0.65 + (n.rawCount / maxCount) * 1.05).toFixed(2)),
      fx: n.fx,
      fy: n.fy,
      rawCount: n.rawCount,
    }));

    const edges = links.map((e) => ({
      source: e.source,
      target: e.target,
      relation: e.relation || `${e.weight}`,
      weight: e.weight,
      width: Number((1.6 + (e.weight / maxEdgeW) * 6.0).toFixed(1)),
      dash: e.scope === 'personal' ? 'dashed' : undefined,
      emphasis: e.emphasis,
    }));

    return { nodes, edges, height: totalH };
  });

  const graphViewItems = $derived([
    { value: 'sankey', label: t.room.graphViewSankey },
    { value: 'force', label: t.room.graphViewForce },
  ]);

  const legendEntries = $derived([
    { label: t.room.graphLegendTypes, shape: 'circle', tone: 'category1' },
    { label: t.room.graphLegendPersonal, shape: 'circle', tone: 'category8' },
    { label: t.room.graphLegendTools, shape: 'circle', tone: 'category2' },
    { label: t.room.graphLegendLevels, shape: 'circle', tone: 'category3' },
    { label: t.room.graphLegendPractices, shape: 'circle', tone: 'category5' },
    { label: t.room.graphLegendCareer, shape: 'circle', tone: 'category6' },
  ]);

  const forceFocusId = $derived(
    selectedScope === 'personal'
      ? 'scope:personal'
      : selectedSector !== 'all' && !analysis.funnel.lowN
        ? `type:${selectedSector}`
        : null
  );
  const forceSelectedIds = $derived(
    selectedNodeId ? [selectedNodeId] : forceFocusId ? [forceFocusId] : []
  );

  const selectedNodeSummary = $derived.by(() => {
    if (!selectedNodeId) return null;
    const node = structuredForceData.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return null;
    const incident = structuredForceData.edges
      .filter((e) => e.source === selectedNodeId || e.target === selectedNodeId)
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 5)
      .map((e) => {
        const otherId = e.source === selectedNodeId ? e.target : e.source;
        const other = structuredForceData.nodes.find((n) => n.id === otherId);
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

  const themedStats = $derived(
    analysis.stats.filter((st) =>
      selectedTheme === 'core' ? st.tier === 'core' : st.deepTheme === selectedTheme
    )
  );

  const visibleStats = $derived(
    selectedQuestionId === 'all'
      ? themedStats
      : themedStats.filter((st) => st.id === selectedQuestionId)
  );

  function formatAnalysisTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleTimeString(lang === 'fr' ? 'fr-CA' : 'en-CA', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '—';
    }
  }

  const dossier = $derived.by(() => {
    if (isLive) {
      if (liveAnalysis) {
        const block = liveAnalysis[lang] || liveAnalysis.fr || liveAnalysis.en;
        if (block) {
          return {
            source: liveAnalysis.source || 'llm',
            model: liveAnalysis.model || 'rules-v1',
            generatedAt: liveAnalysis.generatedAt || '',
            isPreview: effectiveStatus !== 'closed',
            title: block.title || '',
            findings: (block.findings || []).map((f) => f.text),
            tensions: (block.tensions || []).map((x) => (typeof x === 'string' ? x : x.text)),
            lifecycleTakeaway: block.lifecycleTakeaway || '',
            notice: block.notice || '',
          };
        }
      }
      if (effectiveStatus === 'closed' && analysis.funnel.submitted > 0) {
        const sim = buildAgentDossier(analysis, lang);
        return {
          source: 'rules-fallback',
          model: 'rules-v1',
          generatedAt: liveResults?.updatedAt || sim.generatedAt,
          isPreview: false,
          title: sim.title,
          findings: sim.findings.map((f) => f.text),
          tensions: sim.tensions.map((x) => x.text),
          lifecycleTakeaway: sim.lifecycleTakeaway,
          notice:
            lang === 'fr'
              ? 'Analyse pré-écrite par règles à partir des agrégats (sans IA)'
              : 'Rule-based pre-written analysis from aggregates (without AI)',
        };
      }
      return null;
    }

    if (effectiveStatus === 'closed' && analysis.funnel.submitted > 0) {
      const sim = buildAgentDossier(analysis, lang, simAnalysisAt || new Date().toISOString());
      return {
        source: 'simulation',
        model: sim.model,
        generatedAt: sim.generatedAt,
        isPreview: false,
        title: sim.title,
        findings: sim.findings.map((f) => f.text),
        tensions: sim.tensions.map((x) => x.text),
        lifecycleTakeaway: sim.lifecycleTakeaway,
        notice: sim.notice,
      };
    }
    return null;
  });

  const TONES = ['category1', 'category2', 'category3', 'category4', 'category5', 'category6', 'category7', 'category8'];
  const LOLLIPOP_TONES = ['category2', 'category3', 'category4', 'category5', 'category6', 'category7', 'category8'];

  const AXIS_SHORT = {
    claude: { fr: 'Claude', en: 'Claude' },
    codex: { fr: 'Codex', en: 'Codex' },
    muse: { fr: 'Muse', en: 'Muse' },
    agy: { fr: 'Antigr.', en: 'Antigr.' },
    opencode: { fr: 'OpCode', en: 'OpCode' },
    kimi: { fr: 'Kimi', en: 'Kimi' },
    glm: { fr: 'GLM', en: 'GLM' },
    vibe: { fr: 'Vibe', en: 'Vibe' },
    ide: { fr: 'IDE', en: 'IDE' },
    aucun: { fr: 'Aucun', en: 'None' },
    chatgpt: { fr: 'ChatGPT', en: 'ChatGPT' },
    copilot: { fr: 'Copilot', en: 'Copilot' },
    gemini: { fr: 'Gemini', en: 'Gemini' },
    lechat: { fr: 'Le Chat', en: 'Le Chat' },
    open_local: { fr: 'Local', en: 'Local' },
    aucune: { fr: 'Aucune', en: 'None' },
    sk_arch: { fr: 'Archi', en: 'Arch.' },
    sk_context: { fr: 'Specs', en: 'Specs' },
    sk_review: { fr: 'Revue', en: 'Review' },
    sk_product: { fr: 'Produit', en: 'Product' },
    sk_orchestrate: { fr: 'Agents', en: 'Agents' },
    sk_core: { fr: 'Fondam.', en: 'Core' },
    imp_vneg: { fr: 'Très nég.', en: 'Very neg.' },
    imp_neg: { fr: 'Négatif', en: 'Negative' },
    imp_pos: { fr: 'Positif', en: 'Positive' },
    imp_vpos: { fr: 'Très pos.', en: 'Very pos.' },
    co_vneg: { fr: 'Très préocc.', en: 'Very conc.' },
    co_neg: { fr: 'Préoccup.', en: 'Concerning' },
    co_pos: { fr: 'Enthous.', en: 'Encourag.' },
    co_vpos: { fr: 'Très enth.', en: 'Very enc.' },
    cl_m2: { fr: 'Très lourde', en: 'Much heav.' },
    cl_m1: { fr: 'Alourdie', en: 'Heavier' },
    cl_p1: { fr: 'Allégée', en: 'Lighter' },
    cl_p2: { fr: 'Très allég.', en: 'Much light.' },
  };

  function axisShortLabel(o, maxLen = 10) {
    const mapped = AXIS_SHORT[o.id];
    if (mapped) return mapped[lang] || mapped.fr;
    const raw = o.short || o.id;
    return raw.length <= maxLen ? raw : `${raw.slice(0, maxLen - 1)}…`;
  }

  function optionPctForContext(st, o, scope, sector) {
    if (st.theme === 'company_type') {
      return o.masked || typeof o.pct !== 'number' ? null : o.pct;
    }
    if (scope === 'personal') {
      const cell = o.byScope?.personal;
      return !cell || cell.masked || typeof cell.pct !== 'number' ? null : cell.pct;
    }
    if (sector !== 'all' && !analysis.funnel.lowN) {
      const cell = o.byType?.[sector];
      return !cell || cell.masked || typeof cell.pct !== 'number' ? null : cell.pct;
    }
    if (scope === 'enterprise') {
      const cell = o.byScope?.enterprise;
      return !cell || cell.masked || typeof cell.pct !== 'number' ? null : cell.pct;
    }
    return o.masked || typeof o.pct !== 'number' ? null : o.pct;
  }

  function questionDenomForContext(st, scope, sector) {
    if (st.theme === 'company_type') return st.n;
    if (scope === 'personal') return st.nByScope?.personal ?? 0;
    if (sector !== 'all' && !analysis.funnel.lowN) {
      const d = st.nByType?.[sector];
      return typeof d === 'number' && d >= MIN_TYPE_SIZE ? d : 0;
    }
    if (scope === 'enterprise') return st.nByScope?.enterprise ?? 0;
    return st.n;
  }

  function hasUnmaskedData(st, scope, sector) {
    return st.options.some((o) => optionPctForContext(st, o, scope, sector) !== null);
  }

  function maskedLabels(st, scope, sector) {
    return st.options
      .filter((o) => optionPctForContext(st, o, scope, sector) === null)
      .map((o) => o.short);
  }

  function normalizeTo100(items) {
    const sum = items.reduce((s, it) => s + it.value, 0);
    if (sum <= 0 || sum === 100) return items;
    const scaled = items.map((it) => ({ ...it, value: Math.round((it.value * 100) / sum) }));
    const diff = 100 - scaled.reduce((s, it) => s + it.value, 0);
    if (diff !== 0 && scaled.length > 0) {
      let maxIdx = 0;
      for (let i = 1; i < scaled.length; i++) {
        if (scaled[i].value > scaled[maxIdx].value) maxIdx = i;
      }
      scaled[maxIdx] = { ...scaled[maxIdx], value: Math.max(0, scaled[maxIdx].value + diff) };
    }
    return scaled;
  }

  function chartKindForDetail(st) {
    if (st.scaleKind === 'bipolar') return 'divergent';
    if (st.theme === 'company_type' || st.theme === 'role_shift' || st.theme === 'career_role_change' || st.theme === 'career_time_split') return 'donut';
    if (st.type === 'multi') return 'lollipop';
    if (st.type === 'scale' || st.theme === 'autonomy' || st.theme === 'career_junior_hiring') return 'stacked';
    if (st.theme === 'hidden_decision' || st.theme === 'dormant_agents' || st.theme === 'decision_trace' || st.theme === 'career_title_evolution') return 'waffle';
    return 'bar';
  }

  // DivergentBarChart pour échelles bipolaires : négatifs à gauche (< 0), positifs à droite (> 0)
  function buildDivergentData(st, scope, sector) {
    const ns = new Set(st.nonSubstantive || []);
    const mainOpts = st.options.filter((o) => !ns.has(o.id));
    const neutralIdx = mainOpts.findIndex((o) => o.id === st.neutralOptionId);
    const bars = [];
    let neutralPct = null;
    let nspPct = null;

    mainOpts.forEach((o, idx) => {
      const pct = optionPctForContext(st, o, scope, sector);
      if (idx === neutralIdx) {
        neutralPct = pct;
        return;
      }
      if (pct === null) return;
      if (idx < neutralIdx) {
        bars.push({ label: axisShortLabel(o, 12), value: -pct, tone: 'negative' });
      } else {
        bars.push({ label: axisShortLabel(o, 12), value: pct, tone: 'positive' });
      }
    });

    for (const o of st.options) {
      if (ns.has(o.id)) {
        const p = optionPctForContext(st, o, scope, sector);
        if (p !== null) nspPct = p;
      }
    }
    return { bars, neutralPct, nspPct };
  }

  // DumbbellChart Entreprise ↔ Pratique perso (pour les questions contextuelles)
  function buildDumbbellData(st) {
    if (!st.contextual) return [];
    const rows = [];
    for (const o of st.options) {
      const ent = o.byScope?.enterprise;
      const per = o.byScope?.personal;
      if (!ent || ent.masked || typeof ent.pct !== 'number') continue;
      if (!per || per.masked || typeof per.pct !== 'number') continue;
      rows.push({
        category: axisShortLabel(o, 15),
        low: ent.pct,
        high: per.pct,
        entPct: ent.pct,
        perPct: per.pct,
        delta: per.pct - ent.pct,
      });
    }
    return rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 8);
  }

  function buildDonutData(st, scope, sector) {
    const raw = st.options
      .map((o, idx) => {
        const pct = optionPctForContext(st, o, scope, sector);
        if (pct === null) return null;
        return { id: o.id, label: o.short, value: pct, tone: TONES[idx % TONES.length] };
      })
      .filter(Boolean);
    return normalizeTo100(raw);
  }

  function buildLollipopData(st, scope, sector) {
    return st.options
      .map((o, idx) => {
        const pct = optionPctForContext(st, o, scope, sector);
        if (pct === null) return null;
        return { label: axisShortLabel(o), value: pct, tone: LOLLIPOP_TONES[idx % LOLLIPOP_TONES.length] };
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value);
  }

  function buildStackedData(st, scope, sector, compareAll = false) {
    const buildBar = (label, sc, sec) => {
      const visible = st.options
        .map((o, idx) => {
          const pct = optionPctForContext(st, o, sc, sec);
          if (pct === null) return null;
          return { label: o.short, value: pct, tone: TONES[idx % TONES.length] };
        })
        .filter(Boolean);
      if (visible.length === 0) return null;
      return { label, segments: normalizeTo100(visible) };
    };

    const groups = [];
    const roomBar = buildBar(lang === 'fr' ? 'Salle' : 'Room', 'all', 'all');
    if (roomBar) groups.push(roomBar);

    if (st.contextual || compareAll) {
      const perBar = buildBar(t.typeLabels.personal, 'personal', 'all');
      if (perBar) groups.push(perBar);
    }

    if (!analysis.funnel.lowN && scope !== 'personal') {
      const targets = compareAll || sector === 'all' ? TYPES : [sector];
      for (const tp of targets) {
        if (isSectorDisabled(tp)) continue;
        const b = buildBar(t.typeLabels[tp], 'enterprise', tp);
        if (b) groups.push(b);
      }
    }
    return groups;
  }

  function buildHeatmapData(st) {
    const cells = [];
    for (const o of st.options) {
      const y = axisShortLabel(o);
      if (st.contextual) {
        const per = o.byScope?.personal;
        if (per && !per.masked && typeof per.pct === 'number') {
          cells.push({ x: t.typeLabels.personal, y, value: per.pct });
        }
      }
      for (const tp of TYPES) {
        const cell = o.byType?.[tp];
        if (!cell || cell.masked || typeof cell.pct !== 'number') continue;
        cells.push({ x: t.typeLabels[tp], y, value: cell.pct });
      }
    }
    return cells;
  }

  function buildWaffleData(st, scope, sector) {
    const raw = st.options
      .map((o, idx) => {
        const pct = optionPctForContext(st, o, scope, sector);
        if (pct === null) return null;
        return { label: o.short, value: pct, tone: TONES[idx % TONES.length] };
      })
      .filter(Boolean);
    return normalizeTo100(raw);
  }

  function buildVerticalBarData(st, scope, sector) {
    return st.options
      .map((o, idx) => {
        const pct = optionPctForContext(st, o, scope, sector);
        if (pct === null) return null;
        return { label: axisShortLabel(o), value: pct, tone: TONES[idx % TONES.length] };
      })
      .filter(Boolean);
  }

  function formatMaskedCell(cell) {
    if (!cell || cell.masked || typeof cell.pct !== 'number') return t.room.masked;
    return lang === 'fr' ? `${cell.pct} %` : `${cell.pct}%`;
  }

  function buildStatColumns(st) {
    const base = [
      { key: 'option', label: t.room.colOption },
      { key: 'room', label: t.room.colRoom, align: 'right' },
    ];
    if (st.contextual) {
      base.push(
        { key: 'enterprise', label: t.room.colEnterprise, align: 'right' },
        { key: 'personal', label: t.room.colPersonal, align: 'right' }
      );
    }
    if (!analysis.funnel.lowN) {
      for (const tp of TYPES) {
        base.push({ key: tp, label: t.typeLabels[tp], align: 'right' });
      }
    }
    return base;
  }

  function buildStatRows(st) {
    return st.options.map((o) => {
      const row = {
        option: o[lang] || o.fr,
        room: o.masked || typeof o.pct !== 'number' ? t.room.masked : lang === 'fr' ? `${o.pct} %` : `${o.pct}%`,
      };
      if (st.contextual) {
        row.enterprise = formatMaskedCell(o.byScope?.enterprise);
        row.personal = formatMaskedCell(o.byScope?.personal);
      }
      if (!analysis.funnel.lowN) {
        for (const tp of TYPES) {
          row[tp] = formatMaskedCell(o.byType?.[tp]);
        }
      }
      return row;
    });
  }

  const statsTabItems = $derived([
    { value: 'sector', label: t.room.statsModeSector, content: detailStatsPanel },
    {
      value: 'compare',
      label: t.room.statsModeCompare,
      content: compareStatsPanel,
      disabled: analysis.funnel.lowN,
    },
  ]);
</script>

{#snippet collapsibleTable(st)}
  <Collapsible title={t.room.tableToggleTitle} size="sm">
    {#snippet trailing()}
      <Tag tone="neutral" size="sm">{t.room.tableRowsCount(st.options.length)}</Tag>
    {/snippet}
    <div class="poll-table-wrap">
      <Table columns={buildStatColumns(st)} rows={buildStatRows(st)} />
    </div>
  </Collapsible>
{/snippet}

{#snippet detailStatsPanel()}
  <Stack gap={4}>
    {#each visibleStats as st (st.id)}
      {@const effectiveSector = st.theme === 'company_type' ? 'all' : selectedSector}
      {@const effectiveScope = st.theme === 'company_type' ? 'all' : selectedScope}
      {@const segDenom = questionDenomForContext(st, effectiveScope, effectiveSector)}
      {@const segLabel =
        effectiveScope === 'personal'
          ? t.typeLabels.personal
          : effectiveSector !== 'all'
            ? t.typeLabels[effectiveSector]
            : effectiveScope === 'enterprise'
              ? t.room.scopeEnterprise
              : t.typeLabels.room}
      {@const maskedList = maskedLabels(st, effectiveScope, effectiveSector)}
      {@const dumbbellRows = effectiveScope === 'all' && effectiveSector === 'all' ? buildDumbbellData(st) : []}
      <Card>
        <Stack gap={3}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <div aria-live="polite">
              <Typography variant="h5" as="h4">
                {st.label[lang] || st.label.fr}
                {#if effectiveSector !== 'all' || effectiveScope !== 'all'}
                  — {t.room.segmentInTitle(segLabel, segDenom)}
                {/if}
              </Typography>
            </div>
            <Inline gap={2} wrap={true}>
              <Tag tone={effectiveScope === 'personal' ? 'info' : 'neutral'} size="sm">
                {segLabel} · {t.room.responsesCount(segDenom)}
              </Tag>
              {#if st.contextual}
                <Tag tone="info" size="sm">{t.room.contextualTag}</Tag>
              {/if}
              {#if st.type === 'multi'}
                <Tag tone="neutral" size="sm">{t.room.multiTag}</Tag>
              {/if}
            </Inline>
          </Inline>

          {#if !hasUnmaskedData(st, effectiveScope, effectiveSector)}
            <Alert tone="info" title={t.room.allMaskedNote} />
          {:else}
            {@const kind = chartKindForDetail(st)}
            {#if kind === 'divergent'}
              {@const div = buildDivergentData(st, effectiveScope, effectiveSector)}
              {#if div.bars.length > 0}
                <div class="poll-chart-wrap">
                  <DivergentBarChart
                    data={div.bars}
                    width={640}
                    height={Math.max(190, div.bars.length * 46 + 52)}
                    domain={[-100, 100]}
                    format={(v) => `${Math.abs(v)}%`}
                    label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                  />
                </div>
                {#if div.neutralPct !== null || div.nspPct !== null}
                  <Typography variant="caption" tone="secondary">
                    {t.room.divergentNeutralNote(div.neutralPct, div.nspPct)}
                  </Typography>
                {/if}
              {:else}
                <Alert tone="info" title={t.room.allMaskedNote} />
              {/if}
            {:else if kind === 'donut'}
              {@const donutItems = buildDonutData(st, effectiveScope, effectiveSector)}
              <div class="poll-chart-compact">
                <div class="poll-donut-box">
                  <DonutChart
                    data={donutItems}
                    size={220}
                    thickness={40}
                    centerLabel={`n = ${segDenom}`}
                    label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                    dataLabels={{ format: (v) => `${v}%` }}
                  />
                </div>
                <ul class="poll-donut-legend" aria-hidden="true">
                  {#each donutItems as item (item.id)}
                    <li class:is-active={st.theme === 'company_type' && selectedSector === item.id}>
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
                  data={buildLollipopData(st, effectiveScope, effectiveSector)}
                  orientation="vertical"
                  domain={[0, 100]}
                  width={700}
                  height={250}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                />
              </div>
            {:else if kind === 'stacked'}
              <div class="poll-chart-wrap">
                <StackedBarChart
                  data={buildStackedData(st, effectiveScope, effectiveSector, false)}
                  width={680}
                  height={280}
                  showLegend={true}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                  dataLabels={{ format: (v) => `${v}%` }}
                />
              </div>
            {:else if kind === 'waffle'}
              <div class="poll-waffle-box">
                <WaffleChart
                  data={buildWaffleData(st, effectiveScope, effectiveSector)}
                  totalCells={100}
                  columns={10}
                  size={200}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                />
              </div>
            {:else}
              <div class="poll-chart-wrap">
                <BarChart
                  data={buildVerticalBarData(st, effectiveScope, effectiveSector)}
                  orientation="vertical"
                  domain={[0, 100]}
                  width={640}
                  height={240}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                  dataLabels={{ format: (v) => (lang === 'fr' ? `${v} %` : `${v}%`) }}
                />
              </div>
            {/if}

            {#if dumbbellRows.length >= 2}
              <Divider />
              <Stack gap={2}>
                <Typography variant="body-sm" weight="semibold">{t.room.dumbbellTitle}</Typography>
                <div class="poll-chart-wrap">
                  <DumbbellChart
                    data={dumbbellRows.map((r) => ({ category: r.category, low: r.low, high: r.high }))}
                    width={640}
                    height={Math.max(190, dumbbellRows.length * 36 + 52)}
                    lowTone="category1"
                    highTone="category8"
                    lowLabel={t.room.dumbbellEnterprise}
                    highLabel={t.room.dumbbellPersonal}
                    label={`${t.room.dumbbellTitle} — ${st.label[lang] || st.label.fr}`}
                  />
                </div>
                <Inline gap={2} wrap={true}>
                  {#each dumbbellRows.slice(0, 4) as r (r.category)}
                    <Tag tone={r.delta > 0 ? 'success' : 'neutral'} size="sm">
                      {r.category} : {r.entPct}% → {r.perPct}% ({r.delta >= 0 ? `+${r.delta}` : r.delta} pt)
                    </Tag>
                  {/each}
                </Inline>
              </Stack>
            {/if}

            {#if maskedList.length > 0}
              <Typography variant="caption" tone="secondary">
                {t.room.maskedNote(maskedList.join(', '))}
              </Typography>
            {/if}
          {/if}

          {@render collapsibleTable(st)}
        </Stack>
      </Card>
    {/each}
  </Stack>
{/snippet}

{#snippet compareStatsPanel()}
  <Stack gap={4}>
    {#each visibleStats as st (st.id)}
      {@const dumbbellRows = buildDumbbellData(st)}
      <Card>
        <Stack gap={3}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Typography variant="h5" as="h4">{st.label[lang] || st.label.fr}</Typography>
            <Inline gap={2} wrap={true}>
              <Tag tone="neutral" size="sm">{t.room.responsesCount(st.n)}</Tag>
              {#if st.contextual}
                <Tag tone="info" size="sm">{t.room.contextualTag}</Tag>
              {/if}
            </Inline>
          </Inline>

          {#if !hasUnmaskedData(st, 'all', 'all')}
            <Alert tone="info" title={t.room.allMaskedNote} />
          {:else if st.theme === 'company_type'}
            {@const donutItems = buildDonutData(st, 'all', 'all')}
            <div class="poll-chart-compact">
              <div class="poll-donut-box">
                <DonutChart
                  data={donutItems}
                  size={220}
                  thickness={40}
                  centerLabel={`n = ${st.n}`}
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
          {:else if st.type === 'multi'}
            {@const heatCells = buildHeatmapData(st)}
            {#if heatCells.length > 0}
              <div class="poll-chart-wrap">
                <HeatmapChart
                  data={heatCells}
                  scale="sequential"
                  legend={true}
                  width={680}
                  height={Math.max(220, st.options.length * 32 + 72)}
                  label={st.label[lang] || st.label.fr}
                />
              </div>
            {:else}
              <Alert tone="info" title={t.room.allMaskedNote} />
            {/if}
          {:else}
            {@const stackedGroups = buildStackedData(st, 'all', 'all', true)}
            {#if stackedGroups.length > 0}
              <div class="poll-chart-wrap">
                <StackedBarChart
                  data={stackedGroups}
                  width={700}
                  height={300}
                  showLegend={true}
                  label={st.label[lang] || st.label.fr}
                  dataLabels={{ format: (v) => `${v}%` }}
                />
              </div>
            {:else}
              <Alert tone="info" title={t.room.allMaskedNote} />
            {/if}
          {/if}

          {#if dumbbellRows.length >= 2}
            <Divider />
            <Stack gap={2}>
              <Typography variant="body-sm" weight="semibold">{t.room.dumbbellTitle}</Typography>
              <div class="poll-chart-wrap">
                <DumbbellChart
                  data={dumbbellRows.map((r) => ({ category: r.category, low: r.low, high: r.high }))}
                  width={640}
                  height={Math.max(190, dumbbellRows.length * 36 + 52)}
                  lowTone="category1"
                  highTone="category8"
                  lowLabel={t.room.dumbbellEnterprise}
                  highLabel={t.room.dumbbellPersonal}
                  label={`${t.room.dumbbellTitle} — ${st.label[lang] || st.label.fr}`}
                />
              </div>
            </Stack>
          {/if}

          {@render collapsibleTable(st)}
        </Stack>
      </Card>
    {/each}
  </Stack>
{/snippet}

<Stack gap={5}>
  <!-- Panneau de contrôle : live ou simulation -->
  {#if isLive}
    {#if me?.admin}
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
        </Stack>
      </Card>
    {:else}
      <Inline justify="between" align="center" wrap={true} gap={2}>
        <Inline gap={2} wrap={true}>
          <Badge tone={statusTone}>{t.room.statusLabels[effectiveStatus]}</Badge>
          <Badge tone={liveStreamOk ? 'success' : 'warning'}>
            {liveStreamOk ? t.liveStreamConnected : t.liveStreamReconnecting}
          </Badge>
        </Inline>
        {#if liveAdminError}
          <Alert tone="error" title={liveAdminError} />
        {/if}
      </Inline>
    {/if}
  {:else}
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

        <Grid minItemWidth="220px" gap={4}>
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

          <Slider
            label={t.room.deepShareLabel}
            helperText={t.room.deepShareHelper}
            min={10}
            max={70}
            step={2}
            bind:value={deepPct}
            valueFormatter={(v) => `${v} %`}
            disabled={feedStatus === 'running'}
            onchange={handleParamChange}
          />

          <Slider
            label={t.room.personalShareLabel}
            helperText={t.room.personalShareHelper}
            min={20}
            max={70}
            step={2}
            bind:value={personalSharePct}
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

  <!-- KPI salle (avec répartition contextes, profondeurs et compteur question ouverte seul) -->
  <Grid minItemWidth="190px" gap={3}>
    <KpiCard
      label={t.room.kpiSubmitted}
      value={analysis.funnel.submitted}
      tone="category1"
      locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
    />
    <KpiCard
      label={t.room.kpiScopeSplit}
      value={`${analysis.funnel.byScope?.enterprise || 0} / ${analysis.funnel.byScope?.personal || 0} / ${analysis.funnel.byScope?.both || 0}`}
      tone="category8"
    />
    <KpiCard
      label={t.room.kpiDepthSplit}
      value={`${analysis.funnel.byDepth?.fast || 0} / ${analysis.funnel.byDepth?.deep || 0}`}
      tone="category3"
    />
    <KpiCard
      label={t.room.kpiOpenFeedback}
      value={analysis.funnel.openFeedbackCount !== null ? analysis.funnel.openFeedbackCount : t.room.kpiOpenMasked}
      tone="category4"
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
      <EmptyState title={t.room.emptyTitle} message={isLive ? t.room.emptyLiveMsg : t.room.emptyMsg}>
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
    <!-- Analyse de la salle (LLM / repli règles, N9c préservé) -->
    {#if dossier}
      <Card>
        <Stack gap={4}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Stack gap={1}>
              <Typography variant="caption" tone="secondary">
                {t.room.dossierTitle} — {questionnaire.name[lang] || questionnaire.name.fr}
              </Typography>
              <Typography variant="h4" as="h3">{dossier.title}</Typography>
            </Stack>
            <Inline gap={2} wrap={true}>
              {#if dossier.source === 'rules-fallback'}
                <Badge tone="warning">{t.room.dossierBadgeRules}</Badge>
              {:else}
                <Badge tone="success">
                  {t.room.dossierBadgeModel(dossier.model, dossier.source === 'simulation')}
                </Badge>
              {/if}
              <Badge tone="neutral">{t.room.dossierBadgeTime(formatAnalysisTime(dossier.generatedAt))}</Badge>
              <Badge tone="info">{t.room.dossierBadgeService}</Badge>
              {#if dossier.isPreview}
                <Badge tone="warning">{t.room.dossierBadgePreview}</Badge>
              {/if}
              {#if !isLive}
                <Badge tone="warning">{t.room.dossierBadgeSim}</Badge>
              {/if}
            </Inline>
          </Inline>

          <Divider />

          <Stack gap={2}>
            <Typography variant="h5" as="h4">{t.room.dossierFactsHeading}</Typography>
            <UnorderedList items={dossier.findings} />
          </Stack>

          <Stack gap={2}>
            <Typography variant="h5" as="h4">{t.room.dossierTensionsHeading}</Typography>
            <UnorderedList items={dossier.tensions} />
          </Stack>

          <Alert tone="info" title={t.room.dossierImpactHeading} message={dossier.lifecycleTakeaway} />

          <Stack gap={1}>
            <Typography variant="caption" weight="semibold" tone="secondary">{dossier.notice}</Typography>
            <Typography variant="caption" tone="secondary">
              {t.room.dossierLimits(
                analysis.funnel.submitted,
                analysis.funnel.complete,
                analysis.funnel.partial,
                analysis.funnel.manualCount,
                analysis.funnel.openFeedbackCount
              )}
            </Typography>
          </Stack>
        </Stack>
      </Card>
    {:else}
      <Alert
        tone="info"
        title={t.room.dossierLockedTitle}
        message={isLive && !me?.admin ? t.room.dossierLockedLiveMsg : t.room.dossierLockedMsg}
      >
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

    <!-- Barre de filtres partagés : Couche (Comparé/Entreprise/Perso) + Secteur + Thème -->
    <Card>
      <Stack gap={3}>
        <Inline justify="between" align="center" wrap={true} gap={2}>
          <Inline align="center" gap={2} wrap={true}>
            <Typography variant="h4" as="h3">{t.room.filtersTitle}</Typography>
            <Toggletip
              label={t.room.sectorFilterTipLabel}
              content={t.room.sectorFilterTip}
              triggerLabel={t.room.sectorFilterTipLabel}
              placement="bottom"
            />
          </Inline>

          <Inline align="center" gap={2} wrap={true}>
            <div aria-live="polite">
              <Badge tone={selectedScope === 'personal' || selectedSector !== 'all' ? 'info' : 'neutral'}>
                {t.room.sectorActiveSummary(activeSectorLabel, activeSectorCount, activeSectorShare)}
              </Badge>
            </div>
            {#if selectedScope !== 'all' || selectedSector !== 'all' || selectedTheme !== 'core'}
              <Button
                variant="secondary"
                size="sm"
                type="button"
                onclick={() => {
                  selectedScope = 'all';
                  selectedSector = 'all';
                  selectedTheme = 'core';
                  selectedQuestionId = 'all';
                }}
              >
                {t.room.sectorResetBtn}
              </Button>
            {/if}
          </Inline>
        </Inline>

        <Inline gap={4} wrap={true} align="end">
          <Stack gap={1}>
            <Typography variant="caption" weight="semibold" tone="secondary">
              {t.room.scopeFilterLabel}
            </Typography>
            <div class="poll-switcher-wrap">
              <ContentSwitcher
                items={scopeSwitcherItems}
                bind:value={selectedScope}
                label={t.room.scopeFilterLabel}
                size="md"
              />
            </div>
          </Stack>

          <Stack gap={1}>
            <Typography variant="caption" weight="semibold" tone="secondary">
              {t.room.sectorFilterLabel}
            </Typography>
            <div class="poll-switcher-wrap">
              <ContentSwitcher
                items={sectorSwitcherItems}
                bind:value={selectedSector}
                label={t.room.sectorFilterLabel}
                size="md"
              />
            </div>
          </Stack>
        </Inline>

        <Stack gap={1}>
          <Typography variant="caption" weight="semibold" tone="secondary">
            {t.room.themeFilterLabel}
          </Typography>
          <div class="poll-switcher-wrap">
            <ContentSwitcher
              items={themeSwitcherItems}
              value={selectedTheme}
              label={t.room.themeFilterLabel}
              size="sm"
              onchange={(v) => {
                selectedTheme = v;
                selectedQuestionId = 'all';
              }}
            />
          </div>
        </Stack>
      </Stack>
    </Card>

    <!-- Graphe de la salle (2 couches : Secteurs entreprise + Pratique perso) -->
    <Card>
      <Stack gap={3}>
        <Inline justify="between" align="start" wrap={true} gap={3}>
          <Stack gap={1}>
            <Typography variant="h4" as="h3">
              {t.room.graphTitle}
              {#if selectedSector !== 'all' || selectedScope !== 'all'}
                — {activeSectorLabel}
              {/if}
            </Typography>
            <Typography variant="body-sm" tone="secondary">
              {graphView === 'sankey' ? t.room.graphSubtitleSankey : t.room.graphSubtitleForce}
            </Typography>
          </Stack>

          <ContentSwitcher
            items={graphViewItems}
            bind:value={graphView}
            label={t.room.graphViewLabel}
            size="sm"
          />
        </Inline>

        {#if bipartiteModel.links.length === 0}
          <Alert tone="info" title={t.room.allMaskedNote} />
        {:else if graphView === 'sankey'}
          <div class="poll-sankey-wrap">
            <div class="poll-sankey-inner">
              <SankeyChart
                nodes={sankeyData.nodes}
                links={sankeyData.links}
                label={`${t.room.graphTitle} — ${activeSectorLabel}`}
                width={760}
                height={sankeyData.height}
              />
            </div>
          </div>
          <ul class="poll-graph-legend" aria-label={t.room.graphViewLabel}>
            {#each legendEntries as entry (entry.label)}
              <li>
                <span class="poll-legend-swatch poll-legend-swatch--circle poll-legend-swatch--{entry.tone}"></span>
                <span>{entry.label}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <div class="poll-force-wrap">
            <ForceGraph
              nodes={structuredForceData.nodes}
              edges={structuredForceData.edges}
              label={`${t.room.graphTitle} — ${activeSectorLabel}`}
              width={760}
              height={structuredForceData.height}
              nodeRadius={14}
              showLabels={true}
              iterations={1}
              edgeCurve={0.05}
              legend={legendEntries}
              focusId={forceFocusId}
              selectedIds={forceSelectedIds}
              onSelect={(id) => (selectedNodeId = selectedNodeId === id ? null : id)}
            />
          </div>
          {#if selectedNodeSummary}
            <Alert tone="info" title={selectedNodeSummary} />
          {/if}
        {/if}
      </Stack>
    </Card>

    <!-- Statistiques par question -->
    <Card>
      <Stack gap={4}>
        <Inline justify="between" align="end" wrap={true} gap={3}>
          <Stack gap={1}>
            <Typography variant="h4" as="h3">{t.room.statsTitle}</Typography>
            <Typography variant="body-sm" tone="secondary">
              {analysis.funnel.lowN ? t.room.statsCompareDisabledHint : t.room.statsSubtitle}
            </Typography>
          </Stack>

          <Select label={t.room.statsQuestionFilter} bind:value={selectedQuestionId}>
            <option value="all">{t.room.statsAllQuestions}</option>
            {#each themedStats as st, i}
              <option value={st.id}>{i + 1}. {st.label[lang] || st.label.fr}</option>
            {/each}
          </Select>
        </Inline>

        {#key statsTabsKey}
          <Tabs
            items={statsTabItems}
            activeValue={statsMode}
            label={t.room.statsModeLabel}
            onchange={(v) => (statsMode = v)}
          />
        {/key}
      </Stack>
    </Card>
  {/if}
</Stack>
