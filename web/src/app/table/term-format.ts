import type { PipeTransform } from '@angular/core';
import { Pipe } from '@angular/core';
import type { IssueId, Terms } from '@negotiation/shared/terms';
import { ISSUE_IDS, ISSUES } from '@negotiation/shared/terms';

const NUMBER = new Intl.NumberFormat('en');

export function formatTerm(value: number, issue: IssueId): string {
  return `${NUMBER.format(value)} ${ISSUES[issue].unit}`;
}

export function formatTerms(terms: Terms): string {
  return ISSUE_IDS.map((issue) => formatTerm(terms[issue], issue)).join(', ');
}

@Pipe({ name: 'term' })
export class TermPipe implements PipeTransform {
  transform = formatTerm;
}
