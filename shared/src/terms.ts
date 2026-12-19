export const ISSUE_IDS = ['price', 'delivery', 'warranty'] as const;
export type IssueId = (typeof ISSUE_IDS)[number];

export interface Issue {
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export const ISSUES: Readonly<Record<IssueId, Issue>> = {
  price: { label: 'Price', unit: 'EUR', min: 80_000, max: 120_000, step: 500 },
  delivery: { label: 'Delivery', unit: 'weeks', min: 4, max: 16, step: 1 },
  warranty: { label: 'Warranty', unit: 'months', min: 12, max: 36, step: 3 },
};

/** One complete package: a value for every issue. Partial offers do not exist. */
export type Terms = Readonly<Record<IssueId, number>>;

/** What one side wants. Confidential: it only ever travels to the side it belongs to. */
export interface Brief {
  /** Points at stake on each issue; they add up to 100. */
  readonly weights: Readonly<Record<IssueId, number>>;
  /** The end of each range this side is pulling towards. */
  readonly prefers: Readonly<Record<IssueId, 'min' | 'max'>>;
  /** Reservation value: below this score, no deal is better than this deal. */
  readonly reservation: number;
}

export function isOnGrid({ min, max, step }: Issue, value: number): boolean {
  return value >= min && value <= max && (value - min) % step === 0;
}

/** Every issue is settled, at a value its range allows. Null stands for a field left empty. */
export function isLegalPackage(draft: Readonly<Record<IssueId, number | null>>): draft is Terms {
  return ISSUE_IDS.every((id) => {
    const value = draft[id];
    return value !== null && isOnGrid(ISSUES[id], value);
  });
}

/** Value of a package to one side: 0 is the worst package on the table, 100 the best. */
export function scoreTerms(terms: Terms, brief: Brief): number {
  return ISSUE_IDS.reduce((total, id) => {
    const { min, max } = ISSUES[id];
    const fromMin = (terms[id] - min) / (max - min);
    return total + brief.weights[id] * (brief.prefers[id] === 'max' ? fromMin : 1 - fromMin);
  }, 0);
}
