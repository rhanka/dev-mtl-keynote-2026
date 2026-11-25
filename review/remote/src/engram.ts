// Engram v2 export post-processing for review/remote:
//   1) Encodes the observation layer in `relation` (`co_answered_enterprise` / `co_answered_personal` / `co_answered_both`)
//      while preserving `scope`, `weight_*`, and `lift_*` attributes.
//   2) By default (`full = false`), keeps only significant links for readability:
//      (max(lift_enterprise, lift_personal) >= 1.2) OR (top k = 8 strongest links per node, union),
//      always enforcing `min_cell_size = 5`. Pass `full: true` (`?full=1`) for the complete graph.
import { MIN_CELL_SIZE, buildEngramGraph } from '../../../polls/server/src/analytics.ts';
import type { EngramGraph, EngramLink, FormatId, StoredSubmission } from '../../../polls/server/src/analytics.ts';

export const ENGRAM_MIN_LIFT = 1.2;
export const ENGRAM_TOP_K = 8;

export type EngramRelation =
  | 'co_answered_enterprise'
  | 'co_answered_personal'
  | 'co_answered_both';

export type RemoteEngramLink = Omit<EngramLink, 'relation'> & {
  relation: EngramRelation;
};

export type RemoteEngramGraph = Omit<EngramGraph, 'links'> & {
  links: RemoteEngramLink[];
};

export function engramRelationForScope(scope: EngramLink['scope']): EngramRelation {
  if (scope === 'enterprise') return 'co_answered_enterprise';
  if (scope === 'personal') return 'co_answered_personal';
  return 'co_answered_both';
}

export function linkMaxLift(link: Pick<EngramLink, 'lift_enterprise' | 'lift_personal'>): number | null {
  const a = typeof link.lift_enterprise === 'number' && Number.isFinite(link.lift_enterprise) ? link.lift_enterprise : null;
  const b = typeof link.lift_personal === 'number' && Number.isFinite(link.lift_personal) ? link.lift_personal : null;
  if (a !== null && b !== null) return Math.max(a, b);
  return a ?? b;
}

/**
 * Formats a raw EngramGraph from polls/server/src/analytics.ts for review/remote:
 *   - encodes layer in `relation` (`co_answered_<scope>`)
 *   - enforces `min_cell_size >= 5`
 *   - keeps significant links by default (`lift >= 1.2` OR union of top-`k = 8` strongest links per node)
 *   - keeps all eligible links when `opts.full === true` (`?full=1`)
 */
export function formatEngramGraph(
  raw: EngramGraph,
  opts: { full?: boolean; minLift?: number; topK?: number } = {}
): RemoteEngramGraph {
  const full = opts.full === true;
  const minLift = opts.minLift ?? ENGRAM_MIN_LIFT;
  const topK = opts.topK ?? ENGRAM_TOP_K;

  const eligible: RemoteEngramLink[] = [];
  for (const l of raw.links) {
    if (l.weight < MIN_CELL_SIZE) continue;
    eligible.push({
      ...l,
      relation: engramRelationForScope(l.scope),
    });
  }

  let keptLinks: RemoteEngramLink[];
  if (full) {
    keptLinks = eligible;
  } else {
    const byNode = new Map<string, number[]>();
    for (let i = 0; i < eligible.length; i++) {
      const l = eligible[i];
      let srcList = byNode.get(l.source);
      if (!srcList) {
        srcList = [];
        byNode.set(l.source, srcList);
      }
      srcList.push(i);
      let tgtList = byNode.get(l.target);
      if (!tgtList) {
        tgtList = [];
        byNode.set(l.target, tgtList);
      }
      tgtList.push(i);
    }

    const keepIdx = new Set<number>();
    for (let i = 0; i < eligible.length; i++) {
      const lift = linkMaxLift(eligible[i]);
      if (lift !== null && lift >= minLift) {
        keepIdx.add(i);
      }
    }

    if (topK > 0) {
      for (const idxs of byNode.values()) {
        idxs.sort((a, b) => {
          const la = eligible[a];
          const lb = eligible[b];
          const byWeight = lb.weight - la.weight;
          if (byWeight !== 0) return byWeight;
          const byLift = (linkMaxLift(lb) ?? 0) - (linkMaxLift(la) ?? 0);
          if (byLift !== 0) return byLift;
          return la.source.localeCompare(lb.source) || la.target.localeCompare(lb.target);
        });
        const limit = Math.min(topK, idxs.length);
        for (let j = 0; j < limit; j++) {
          keepIdx.add(idxs[j]);
        }
      }
    }

    keptLinks = eligible.filter((_, i) => keepIdx.has(i));
  }

  return {
    directed: raw.directed,
    multigraph: raw.multigraph,
    graph: {
      ...raw.graph,
      min_cell_size: MIN_CELL_SIZE,
      export_mode: full ? 'full' : 'filtered',
      min_lift: full ? null : minLift,
      top_k_per_node: full ? null : topK,
      unfiltered_links: eligible.length,
    },
    nodes: raw.nodes,
    links: keptLinks,
    hyperedges: raw.hyperedges,
  };
}

export function buildRemoteEngramGraph(
  formatId: FormatId,
  submissions: StoredSubmission[],
  opts: { full?: boolean; nowMs?: number; minLift?: number; topK?: number } = {}
): RemoteEngramGraph {
  const raw = buildEngramGraph(formatId, submissions, opts.nowMs ?? Date.now());
  return formatEngramGraph(raw, { full: opts.full, minLift: opts.minLift, topK: opts.topK });
}
