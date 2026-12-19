/**
 * How much of a match a passage is, from its retrieval score.
 *
 * The answer header and the source card both label the same passage, so both read their wording
 * from here. They disagreed once: the header said "Quoted from the manual" while the card next to
 * it said "Possible match" for the same 0.5 passage, which is two different claims about one
 * source on one screen.
 */
export const STRONG_MATCH_SCORE = 0.8;
export const GOOD_MATCH_SCORE = 0.6;

export type MatchTier = 'strong' | 'good' | 'weak';

export function matchTier(score: number | null | undefined): MatchTier {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return 'weak';
  }

  return score >= STRONG_MATCH_SCORE ? 'strong' : score >= GOOD_MATCH_SCORE ? 'good' : 'weak';
}

export function matchLabel(tier: MatchTier): string {
  return tier === 'strong' ? 'Strong match' : tier === 'good' ? 'Good match' : 'Possible match';
}

export function matchBadgeClass(tier: MatchTier): string {
  if (tier === 'strong') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  }

  return tier === 'good'
    ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
    : 'border-slate-700 bg-slate-800/60 text-slate-300';
}
