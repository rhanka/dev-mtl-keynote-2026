<script>
  import Alert from 'ds/Alert.svelte';
  import Badge from 'ds/Badge.svelte';
  import Card from 'ds/Card.svelte';
  import Collapsible from 'ds/Collapsible.svelte';
  import Inline from 'ds/Inline.svelte';
  import Stack from 'ds/Stack.svelte';
  import Table from 'ds/Table.svelte';
  import Tag from 'ds/Tag.svelte';
  import Typography from 'ds/Typography.svelte';

  import { UI } from './i18n.js';
  import { getCoreQuestions, getOpenQuestion, getQuestionnaire, getScoredQuestions, getThemes } from './sim-engine.js';

  let { lang = 'fr' } = $props();

  const t = $derived(UI[lang] || UI.fr);
  const questionnaire = $derived(getQuestionnaire());
  const core = $derived(getCoreQuestions());
  const themes = $derived(getThemes());
  const scored = $derived(getScoredQuestions());
  const openQ = $derived(getOpenQuestion());

  const columns = $derived([
    { key: 'num', label: t.questions.colNum, align: 'center' },
    { key: 'moment', label: t.questions.colMoment },
    { key: 'question', label: t.questions.colQuestion },
    { key: 'context', label: t.questions.colContext },
    { key: 'type', label: t.questions.colType },
    { key: 'options', label: t.questions.colOptions },
  ]);

  function mapQuestionRow(q, idx) {
    return {
      num: idx + 1,
      moment: q.moment[lang] || q.moment.fr,
      question: q.label[lang] || q.label.fr,
      context: q.contextual
        ? t.questions.contextYes
        : q.skipIfPersonalOnly
          ? t.questions.contextOrgOnly
          : t.questions.contextNo,
      type: t.questions.typeLabels[q.type] || q.type,
      options: q.options.map((o) => o[lang] || o.fr).join(' · '),
    };
  }

  const coreRows = $derived(core.map(mapQuestionRow));
</script>

<Stack gap={4}>
  <Card>
    <Stack gap={3}>
      <Inline justify="between" align="center" wrap={true} gap={2}>
        <Stack gap={1}>
          <Typography variant="h4" as="h2">
            {t.questions.title} — {questionnaire.name[lang] || questionnaire.name.fr}
          </Typography>
          <Typography variant="body-sm" tone="secondary">{t.questionnaireMeta}</Typography>
        </Stack>
        <Badge tone="success">{t.questionnaireBadge}</Badge>
      </Inline>

      <Typography variant="h5" as="h3">{t.questions.coreHeading}</Typography>
      <div class="poll-table-wrap">
        <Table {columns} rows={coreRows} caption={t.questions.coreHeading} />
      </div>

      <Typography variant="h5" as="h3">{t.questions.deepHeading}</Typography>
      <Stack gap={2}>
        {#each themes as th (th.id)}
          {@const thQs = scored.filter((q) => q.deepTheme === th.id)}
          <Collapsible title={th.label[lang] || th.label.fr} size="sm">
            {#snippet trailing()}
              <Tag tone="neutral" size="sm">{thQs.length} q.</Tag>
            {/snippet}
            <div class="poll-table-wrap">
              <Table {columns} rows={thQs.map(mapQuestionRow)} />
            </div>
          </Collapsible>
        {/each}
      </Stack>

      {#if openQ}
        <Typography variant="h5" as="h3">{t.questions.closingHeading}</Typography>
        <Alert
          tone="info"
          title={openQ.label[lang] || openQ.label.fr}
          message={openQ.placeholder?.[lang] || openQ.placeholder?.fr || ''}
        />
      {/if}

      <Alert tone="info" title={t.questions.extraNote} />
    </Stack>
  </Card>
</Stack>
