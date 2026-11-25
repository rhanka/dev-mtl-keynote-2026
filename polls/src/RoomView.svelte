<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import BarChart from 'ds/BarChart.svelte';
  import Button from 'ds/Button.svelte';
  import Card from 'ds/Card.svelte';
  import Collapsible from 'ds/Collapsible.svelte';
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
  let selectedSector = $state('all');
  let statsMode = $state('sector');
  let statsTabsKey = $state(0);
  let graphView = $state('sankey');
  let simAnalysisAt = $state('');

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
      selectedSector = 'all';
      statsMode = 'sector';
      statsTabsKey += 1;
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
    if (processed === 0 && manualRows.length === 0) {
      cohort = generateCohort(formatId, participants, noOpenPct);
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
    selectedSector = 'all';
    statsMode = 'sector';
    statsTabsKey += 1;
    onResetAll?.();
  }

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

  // Effectifs par secteur (compatibles simulation et API live)
  const sectorCounts = $derived.by(() => {
    const st0 = analysis.stats.find((s) => s.theme === 'company_type') || analysis.stats[0];
    const counts = {};
    for (const tp of TYPES) {
      const fromDenom = st0?.nByType?.[tp];
      if (typeof fromDenom === 'number') {
        counts[tp] = fromDenom;
        continue;
      }
      const opt = st0?.options?.find((o) => o.id === tp);
      if (opt && !opt.masked && typeof opt.n === 'number') {
        counts[tp] = opt.n;
      } else {
        counts[tp] = null;
      }
    }
    return counts;
  });

  function isSectorDisabled(tp) {
    if (analysis.funnel.lowN) return true;
    const cnt = sectorCounts[tp];
    return typeof cnt !== 'number' || cnt < MIN_TYPE_SIZE;
  }

  // Repli automatique vers « Salle entière » si le secteur choisi devient indisponible ou sous 120 réponses
  $effect(() => {
    if (selectedSector !== 'all' && isSectorDisabled(selectedSector)) {
      selectedSector = 'all';
    }
    if (analysis.funnel.lowN && statsMode === 'compare') {
      statsMode = 'sector';
      statsTabsKey += 1;
    }
  });

  const sectorSwitcherItems = $derived([
    { value: 'all', label: t.typeLabels.room, disabled: false },
    ...TYPES.map((tp) => {
      const cnt = sectorCounts[tp];
      const disabled = isSectorDisabled(tp);
      let label = t.typeLabels[tp];
      if (!analysis.funnel.lowN && disabled) {
        label = cnt === null || cnt < MIN_CELL ? `${label} (n<5)` : `${label} (<${MIN_TYPE_SIZE})`;
      }
      return { value: tp, label, disabled };
    }),
  ]);

  const activeSectorCount = $derived(
    selectedSector === 'all' ? analysis.funnel.submitted : (sectorCounts[selectedSector] ?? 0)
  );
  const activeSectorLabel = $derived(
    selectedSector === 'all' ? t.typeLabels.room : t.typeLabels[selectedSector]
  );
  const activeSectorShare = $derived(
    selectedSector !== 'all' && analysis.funnel.submitted > 0
      ? Math.round((100 * activeSectorCount) / analysis.funnel.submitted)
      : null
  );

  // Données brutes du graphe (live ou simulation)
  const rawGraphNodes = $derived(
    (isLive ? liveGraph?.nodes || [] : simGraphAnalysis.graph.nodes).map((n) =>
      n.id === 'room:all' ? { ...n, label: t.typeLabels.room } : n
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

  const FAMILY_ORDER = { tools: 0, levels: 1, practices: 2 };
  const FAMILY_TONE = {
    company_type: 'category1',
    tools: 'category2',
    levels: 'category3',
    practices: 'category5',
  };

  function themeFamily(theme) {
    if (theme === 'code_tools' || theme === 'general_ai') return 'tools';
    if (
      theme === 'maturity_sdlc' ||
      theme === 'maturity_governance' ||
      theme === 'maturity_business' ||
      theme === 'autonomy'
    ) {
      return 'levels';
    }
    return 'practices';
  }

  function typeCellCount(st, o, tp) {
    if (analysis.funnel.lowN || !o.byType) return null;
    const cell = o.byType[tp];
    if (cell && typeof cell === 'object') {
      return cell.masked || typeof cell.n !== 'number' || cell.n < MIN_CELL ? null : cell.n;
    }
    const denom = st.nByType ? st.nByType[tp] : null;
    if (typeof cell !== 'number' || typeof denom !== 'number' || cell < MIN_CELL || denom < MIN_TYPE_SIZE) {
      return null;
    }
    return cell;
  }

  // Extrait les liens bipartites propres (secteurs -> réponses, >= 5 réponses communes)
  const bipartiteModel = $derived.by(() => {
    const nodeById = new Map(rawGraphNodes.map((n) => [n.id, n]));
    const answerEdges = rawGraphEdges.filter(
      (e) => e.kind === 'answers' && typeof e.weight === 'number' && e.weight >= MIN_CELL
    );

    const sectorNodeId = selectedSector !== 'all' ? `type:${selectedSector}` : null;
    let links = sectorNodeId
      ? answerEdges.filter((e) => e.source === sectorNodeId)
      : answerEdges.slice();

    // Si un secteur précis a peu de liens à fort lift (< 4), complète avec ses réponses principales >= 5
    const extraNodes = new Map();
    if (sectorNodeId && links.length < 4 && !analysis.funnel.lowN) {
      const existingTargets = new Set(links.map((e) => e.target));
      const candidates = [];
      for (const st of analysis.stats) {
        if (st.theme === 'company_type') continue;
        const denom = st.nByType?.[selectedSector];
        if (typeof denom !== 'number' || denom < MIN_TYPE_SIZE) continue;
        const family = themeFamily(st.theme);
        for (const o of st.options) {
          const cnt = typeCellCount(st, o, selectedSector);
          if (cnt === null) continue;
          const targetId = `${st.id}:${o.id}`;
          if (existingTargets.has(targetId)) continue;
          const pct = Math.round((100 * cnt) / denom);
          candidates.push({
            targetId,
            label: o.short,
            family,
            tone: FAMILY_TONE[family],
            count: cnt,
            pct,
          });
        }
      }
      candidates.sort((a, b) => b.count - a.count);
      for (const c of candidates.slice(0, 10 - links.length)) {
        if (!nodeById.has(c.targetId)) {
          extraNodes.set(c.targetId, {
            id: c.targetId,
            label: c.label,
            group: c.family,
            tone: c.tone,
            rawCount: c.count,
          });
        }
        links.push({
          source: sectorNodeId,
          target: c.targetId,
          weight: c.count,
          relation: `${c.pct} % (${c.count})`,
          kind: 'answers',
        });
      }
    }

    // Trie les réponses cibles par poids agrégé et garde les 12 plus parlantes pour éviter toute surcharge
    const targetWeight = new Map();
    for (const e of links) {
      targetWeight.set(e.target, (targetWeight.get(e.target) || 0) + e.weight);
    }
    const sortedTargetIds = [...targetWeight.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    const keptTargetSet = new Set(sortedTargetIds.slice(0, 12));

    const keptLinks = [];
    const residualBySource = new Map();
    for (const e of links) {
      if (keptTargetSet.has(e.target)) {
        keptLinks.push(e);
      } else {
        residualBySource.set(e.source, (residualBySource.get(e.source) || 0) + e.weight);
      }
    }

    // Regroupe les liens secondaires résiduels dans « Autres (n<5) » seulement si le cumul >= 5
    const otherId = 'answer:other';
    let hasOther = false;
    for (const [src, sum] of residualBySource) {
      if (sum >= MIN_CELL) {
        hasOther = true;
        keptLinks.push({
          source: src,
          target: otherId,
          weight: sum,
          relation: `${sum}`,
          kind: 'answers',
        });
      }
    }

    const activeSources = new Set(keptLinks.map((e) => e.source));
    const leftNodes = [];
    if (analysis.funnel.lowN) {
      const rn = nodeById.get('room:all');
      if (rn && activeSources.has('room:all')) {
        leftNodes.push({
          id: 'room:all',
          label: t.typeLabels.room,
          group: 'company_type',
          tone: 'category1',
          rawCount: rn.rawCount || analysis.funnel.submitted,
        });
      }
    } else {
      for (const tp of TYPES) {
        const id = `type:${tp}`;
        if (!activeSources.has(id)) continue;
        const existing = nodeById.get(id);
        leftNodes.push({
          id,
          label: t.typeLabels[tp],
          group: 'company_type',
          tone: TYPE_TONES[tp] || 'category1',
          rawCount: existing?.rawCount || sectorCounts[tp] || 0,
        });
      }
    }

    const rightNodes = [...keptTargetSet]
      .map((id) => {
        const n = nodeById.get(id) || extraNodes.get(id);
        if (!n) return null;
        const family = n.group && FAMILY_ORDER[n.group] !== undefined ? n.group : 'practices';
        return {
          id,
          label: n.label,
          group: family,
          tone: FAMILY_TONE[family] || 'category7',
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

    if (hasOther) {
      rightNodes.push({
        id: otherId,
        label: t.room.graphOtherBucket,
        group: 'practices',
        tone: 'category7',
        rawCount: [...residualBySource.values()].reduce((s, v) => s + v, 0),
      });
    }

    return { leftNodes, rightNodes, links: keptLinks };
  });

  // 1. Données SankeyChart (disposition bipartite recommandée par le DS)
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
    const height = Math.max(360, bipartiteModel.rightNodes.length * 38 + 44);
    return { nodes, links, height };
  });

  // 2. Données ForceGraph structuré en 2 colonnes (fx/fy épinglés, cercles >= 14 px, arêtes pondérées 1,5..8 px)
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

    const totalH = Math.max(360, cursorY + 20);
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

    const top5Cutoff =
      links
        .map((e) => e.weight)
        .sort((a, b) => b - a)[Math.min(4, Math.max(0, links.length - 1))] || 0;

    const edges = links.map((e) => ({
      source: e.source,
      target: e.target,
      relation: e.relation || `${e.weight}`,
      weight: e.weight,
      width: Number((1.6 + (e.weight / maxEdgeW) * 6.4).toFixed(1)),
      emphasis: e.weight >= top5Cutoff && links.length > 3,
    }));

    return { nodes, edges, height: totalH };
  });

  const graphViewItems = $derived([
    { value: 'sankey', label: t.room.graphViewSankey },
    { value: 'force', label: t.room.graphViewForce },
  ]);

  const legendEntries = $derived([
    { label: t.room.graphLegendTypes, shape: 'circle', tone: 'category1' },
    { label: t.room.graphLegendTools, shape: 'circle', tone: 'category2' },
    { label: t.room.graphLegendLevels, shape: 'circle', tone: 'category3' },
    { label: t.room.graphLegendPractices, shape: 'circle', tone: 'category5' },
  ]);

  const forceFocusId = $derived(
    selectedSector !== 'all' && !analysis.funnel.lowN ? `type:${selectedSector}` : null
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

  const visibleStats = $derived(
    selectedQuestionId === 'all'
      ? analysis.stats
      : analysis.stats.filter((st) => st.id === selectedQuestionId)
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
        const sim = buildAgentDossier(analysis.id || formatId, analysis, lang);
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
      const sim = buildAgentDossier(
        analysis.id || formatId,
        analysis,
        lang,
        simAnalysisAt || new Date().toISOString()
      );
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

  // Évite category1 sur LollipopChart afin que l'étiquette de valeur reste foncée sur fond clair.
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
  const AXIS_SHORT = {
    manuf: { fr: 'Manuf.', en: 'Manuf.' },
    services: { fr: 'Services', en: 'Services' },
    pme: { fr: 'PME', en: 'SME' },
    startup: { fr: 'Startup', en: 'Startup' },
    autre: { fr: 'Autre', en: 'Other' },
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

  function questionSectorDenom(st, sector) {
    if (sector === 'all' || st.theme === 'company_type' || analysis.funnel.lowN) return st.n;
    const denom = st.nByType?.[sector];
    return typeof denom === 'number' && denom >= MIN_TYPE_SIZE ? denom : 0;
  }

  function optionPctForSector(st, o, sector) {
    if (sector === 'all' || st.theme === 'company_type' || analysis.funnel.lowN) {
      return optionPct(st, o);
    }
    return typeCellPct(st, o, sector);
  }

  function hasUnmaskedData(st, sector = 'all') {
    return st.options.some((o) => optionPctForSector(st, o, sector) !== null);
  }

  function maskedLabelsForSector(st, sector) {
    return st.options
      .filter((o) => optionPctForSector(st, o, sector) === null)
      .map((o) => o.short);
  }

  // Recalcule les parts sur les seules options affichées (somme = 100 %) pour les échelles / parts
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

  // Choix du graphique DS selon la nature de la question (vue par secteur)
  function chartKindForSector(st) {
    if (st.theme === 'company_type' || st.theme === 'role_shift' || st.theme === 'org_intent') return 'donut';
    if (st.type === 'multi') return 'lollipop';
    if (st.type === 'scale' || st.theme === 'autonomy') return 'stacked';
    if (
      st.theme === 'hidden_decision' ||
      st.theme === 'governance' ||
      st.theme === 'dormant_agents' ||
      st.theme === 'decision_trace'
    ) {
      return 'waffle';
    }
    return 'bar';
  }

  function buildDonutData(st, sector) {
    const raw = st.options
      .map((o, idx) => {
        const pct = optionPctForSector(st, o, sector);
        if (pct === null) return null;
        return {
          id: o.id,
          label: o.short,
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
    return normalizeTo100(raw);
  }

  function buildLollipopData(st, sector) {
    return st.options
      .map((o, idx) => {
        const pct = optionPctForSector(st, o, sector);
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

  // StackedBarChart 100 % : en vue secteur, compare Salle + secteur actif (ou Salle + tous si Salle entière)
  function buildStackedData(st, sector, compareAll = false) {
    const buildBar = (label, sec) => {
      const visible = st.options
        .map((o, idx) => {
          const pct = optionPctForSector(st, o, sec);
          if (pct === null) return null;
          return {
            label: o.short,
            value: pct,
            tone: TONES[idx % TONES.length],
          };
        })
        .filter(Boolean);
      if (visible.length === 0) return null;
      return { label, segments: normalizeTo100(visible) };
    };

    const groups = [];
    const roomBar = buildBar(lang === 'fr' ? 'Salle' : 'Room', 'all');
    if (roomBar) groups.push(roomBar);

    if (!analysis.funnel.lowN) {
      const targetSectors = compareAll || sector === 'all' ? TYPES : [sector];
      for (const tp of targetSectors) {
        if (isSectorDisabled(tp)) continue;
        const b = buildBar(t.typeLabels[tp], tp);
        if (b) groups.push(b);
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

  function buildWaffleData(st, sector) {
    const raw = st.options
      .map((o, idx) => {
        const pct = optionPctForSector(st, o, sector);
        if (pct === null) return null;
        return {
          label: o.short,
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
    return normalizeTo100(raw);
  }

  // BarChart vertical : omet strictement les cases masquées (< 5), jamais de 0 factice
  function buildVerticalBarData(st, sector) {
    return st.options
      .map((o, idx) => {
        const pct = optionPctForSector(st, o, sector);
        if (pct === null) return null;
        return {
          label: axisShortLabel(o),
          value: pct,
          tone: TONES[idx % TONES.length],
        };
      })
      .filter(Boolean);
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

  const statsTabItems = $derived([
    { value: 'sector', label: t.room.statsModeSector, content: sectorStatsPanel },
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
      <Table columns={buildStatColumns()} rows={buildStatRows(st)} />
    </div>
  </Collapsible>
{/snippet}

{#snippet sectorStatsPanel()}
  <Stack gap={4}>
    {#each visibleStats as st (st.id)}
      {@const effectiveSector = st.theme === 'company_type' ? 'all' : selectedSector}
      {@const segDenom = questionSectorDenom(st, effectiveSector)}
      {@const segLabel = effectiveSector === 'all' ? t.typeLabels.room : t.typeLabels[effectiveSector]}
      {@const maskedList = maskedLabelsForSector(st, effectiveSector)}
      <Card>
        <Stack gap={3}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <div aria-live="polite">
              <Typography variant="h5" as="h4">
                {st.label[lang] || st.label.fr}
                {#if effectiveSector !== 'all'}
                  — {t.room.segmentInTitle(segLabel, segDenom)}
                {/if}
              </Typography>
            </div>
            <Inline gap={2} wrap={true}>
              <Tag tone={effectiveSector === 'all' ? 'neutral' : 'info'} size="sm">
                {segLabel} · {t.room.responsesCount(segDenom)}
              </Tag>
              {#if st.theme === 'company_type'}
                <Tag tone="neutral" size="sm">{t.room.roomDistributionTag}</Tag>
              {/if}
              {#if st.type === 'multi'}
                <Tag tone="info" size="sm">{t.room.multiTag}</Tag>
              {/if}
            </Inline>
          </Inline>

          {#if !hasUnmaskedData(st, effectiveSector)}
            <Alert tone="info" title={t.room.allMaskedNote} />
          {:else}
            {@const kind = chartKindForSector(st)}
            {#if kind === 'donut'}
              {@const donutItems = buildDonutData(st, effectiveSector)}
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
                  data={buildLollipopData(st, effectiveSector)}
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
                  data={buildStackedData(st, effectiveSector, false)}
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
                  data={buildWaffleData(st, effectiveSector)}
                  totalCells={100}
                  columns={10}
                  size={200}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                />
              </div>
            {:else}
              <div class="poll-chart-wrap">
                <BarChart
                  data={buildVerticalBarData(st, effectiveSector)}
                  orientation="vertical"
                  domain={[0, 100]}
                  width={640}
                  height={240}
                  label={`${st.label[lang] || st.label.fr} — ${segLabel}`}
                  dataLabels={{ format: (v) => (lang === 'fr' ? `${v} %` : `${v}%`) }}
                />
              </div>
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

          {#if !hasUnmaskedData(st, 'all')}
            <Alert tone="info" title={t.room.allMaskedNote} />
          {:else if st.theme === 'company_type'}
            {@const donutItems = buildDonutData(st, 'all')}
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
            {@const stackedGroups = buildStackedData(st, 'all', true)}
            {#if stackedGroups.length > 0}
              <div class="poll-chart-wrap">
                <StackedBarChart
                  data={stackedGroups}
                  width={700}
                  height={290}
                  showLegend={true}
                  label={st.label[lang] || st.label.fr}
                  dataLabels={{ format: (v) => `${v}%` }}
                />
              </div>
            {:else}
              <Alert tone="info" title={t.room.allMaskedNote} />
            {/if}
          {/if}

          {@render collapsibleTable(st)}
        </Stack>
      </Card>
    {/each}
  </Stack>
{/snippet}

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

  <!-- Compteurs en direct (KpiCard réactif au secteur choisi) -->
  <Grid minItemWidth="210px" gap={3}>
    {#if selectedSector !== 'all' && !analysis.funnel.lowN}
      <KpiCard
        label={`${t.room.kpiSegment} · ${activeSectorLabel}`}
        value={activeSectorCount}
        tone="category2"
        locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
      />
      <KpiCard
        label={t.room.kpiRoomTotal}
        value={analysis.funnel.submitted}
        tone="category1"
        locale={lang === 'fr' ? 'fr-CA' : 'en-CA'}
      />
    {:else}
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
    {/if}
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
    <!-- Section Analyse de la salle (LLM ou repli par règles, chiffres réinjectés) -->
    {#if dossier}
      <Card>
        <Stack gap={4}>
          <Inline justify="between" align="center" wrap={true} gap={2}>
            <Stack gap={1}>
              <Typography variant="caption" tone="secondary">
                {t.room.dossierTitle} — {fmt.id} · {fmt.name[lang] || fmt.name.fr}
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
            <Typography variant="caption" weight="semibold" tone="secondary">
              {dossier.notice}
            </Typography>
            <Typography variant="caption" tone="secondary">
              {t.room.dossierLimits(
                analysis.funnel.submitted,
                analysis.funnel.complete,
                analysis.funnel.partial,
                analysis.funnel.manualCount
              )}
            </Typography>
          </Stack>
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

    <!-- Barre de filtre secteur partagée (pilote les KPI, le graphe et les graphiques par question) -->
    <Card>
      <Stack gap={3}>
        <Inline justify="between" align="center" wrap={true} gap={2}>
          <Inline align="center" gap={2} wrap={true}>
            <Typography variant="h4" as="h3">{t.room.sectorFilterTitle}</Typography>
            <Toggletip
              label={t.room.sectorFilterTipLabel}
              content={t.room.sectorFilterTip}
              triggerLabel={t.room.sectorFilterTipLabel}
              placement="bottom"
            />
          </Inline>

          <Inline align="center" gap={2} wrap={true}>
            <div aria-live="polite">
              <Badge tone={selectedSector === 'all' ? 'neutral' : 'info'}>
                {t.room.sectorActiveSummary(activeSectorLabel, activeSectorCount, activeSectorShare)}
              </Badge>
            </div>
            {#if selectedSector !== 'all'}
              <Button variant="secondary" size="sm" type="button" onclick={() => (selectedSector = 'all')}>
                {t.room.sectorResetBtn}
              </Button>
            {/if}
          </Inline>
        </Inline>

        <div class="poll-switcher-wrap">
          <ContentSwitcher
            items={sectorSwitcherItems}
            bind:value={selectedSector}
            label={t.room.sectorFilterLabel}
            size="lg"
          />
        </div>
      </Stack>
    </Card>

    <!-- Graphe de la salle (Sankey bipartite par défaut + ForceGraph structuré en colonnes) -->
    <Card>
      <Stack gap={3}>
        <Inline justify="between" align="start" wrap={true} gap={3}>
          <Stack gap={1}>
            <Typography variant="h4" as="h3">
              {t.room.graphTitle}
              {#if selectedSector !== 'all'}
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

    <!-- Statistiques par question et par secteur (Par secteur | Comparer les secteurs) -->
    <Card>
      <Stack gap={4}>
        <Inline justify="between" align="end" wrap={true} gap={3}>
          <Stack gap={1}>
            <Typography variant="h4" as="h3">{t.room.statsTitle}</Typography>
            <Typography variant="body-sm" tone="secondary">
              {analysis.funnel.lowN ? t.room.statsCompareDisabledHint : t.room.statsSubtitle}
            </Typography>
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
