<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Card from 'ds/Card.svelte';
  import Inline from 'ds/Inline.svelte';
  import Stack from 'ds/Stack.svelte';
  import Table from 'ds/Table.svelte';
  import Typography from 'ds/Typography.svelte';

  import { UI } from './i18n.js';
  import { getFormat, getScoredQuestions } from './sim-engine.js';

  let { formatId = 'C', lang = 'fr' } = $props();

  const t = $derived(UI[lang] || UI.fr);
  const fmt = $derived(getFormat(formatId));
  const scored = $derived(getScoredQuestions(formatId));

  const columns = $derived([
    { key: 'num', label: t.questions.colNum, align: 'center' },
    { key: 'moment', label: t.questions.colMoment },
    { key: 'question', label: t.questions.colQuestion },
    { key: 'type', label: t.questions.colType },
    { key: 'options', label: t.questions.colOptions },
  ]);

  const rows = $derived(
    scored.map((q, idx) => ({
      num: idx + 1,
      moment: q.moment[lang] || q.moment.fr,
      question: q.label[lang] || q.label.fr,
      type: t.questions.typeLabels[q.type] || q.type,
      options: q.options.map((o) => o[lang] || o.fr).join(' · '),
    }))
  );
</script>

<Stack gap={4}>
  <Card>
    <Stack gap={3}>
      <Inline justify="between" align="center" wrap={true} gap={2}>
        <Stack gap={1}>
          <Typography variant="h4" as="h2">
            {t.questions.title} — {fmt.id} · {fmt.name[lang] || fmt.name.fr}
          </Typography>
          <Typography variant="body-sm" tone="secondary">
            {t.seriesMeta(scored.length, fmt.estimatedSeconds.min, fmt.estimatedSeconds.max)}
          </Typography>
        </Stack>
        {#if fmt.id === 'C'}
          <Badge tone="success">{t.recommended}</Badge>
        {/if}
      </Inline>

      <Table {columns} {rows} caption={`${fmt.id} · ${fmt.name[lang] || fmt.name.fr}`} />

      <Alert tone="info" title={t.questions.extraNote} />
    </Stack>
  </Card>
</Stack>
