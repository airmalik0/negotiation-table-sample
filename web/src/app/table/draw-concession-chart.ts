import { PARTIES } from '@negotiation/shared/protocol';
import { axisBottom, axisLeft } from 'd3-axis';
import { scaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import { line } from 'd3-shape';
import type { ScoredOffer } from './scored-offer';

interface ChartData {
  readonly offers: readonly ScoredOffer[];
  readonly reservation: number;
  readonly width: number;
}

const HEIGHT = 240;
const MARGIN = { top: 16, right: 104, bottom: 40, left: 36 };
const MIN_ROUNDS = 6;

/** Draws the whole chart from the data. Safe to call again on the same element. */
export function drawConcessionChart(
  element: SVGSVGElement,
  { offers, reservation, width }: ChartData,
): void {
  const right = Math.max(width - MARGIN.right, MARGIN.left);
  const bottom = HEIGHT - MARGIN.bottom;
  const x = scaleLinear([1, Math.max(MIN_ROUNDS, offers.length)], [MARGIN.left + 12, right]);
  const y = scaleLinear([0, 100], [bottom, MARGIN.top]);

  const svg = select(element).attr('height', HEIGHT);
  const layer = (name: string) =>
    svg.selectAll<SVGGElement, string>(`g.${name}`).data([name]).join('g').attr('class', name);

  layer('y-axis')
    .attr('transform', `translate(${String(MARGIN.left)},0)`)
    .call(
      axisLeft(y)
        .tickValues([0, 25, 50, 75, 100])
        .tickSize(MARGIN.left - right),
    );
  layer('x-axis')
    .attr('transform', `translate(0,${String(bottom)})`)
    .call(
      axisBottom(x)
        .tickValues(x.ticks().filter(Number.isInteger))
        .tickFormat((round) => `#${String(round)}`)
        .tickSize(0)
        .tickPadding(12),
    );

  const walkAway = layer('walk-away').attr('transform', `translate(0,${String(y(reservation))})`);
  walkAway.selectAll('line').data([null]).join('line').attr('x1', MARGIN.left).attr('x2', right);
  walkAway
    .selectAll('text')
    .data([`Walk-away ${String(reservation)}`])
    .join('text')
    .attr('x', right + 8)
    .attr('dy', '0.32em')
    .text((label) => label);

  const path = line<ScoredOffer>(
    ({ round }) => x(round),
    ({ score }) => y(score),
  );
  layer('series')
    .selectAll('path')
    .data(PARTIES)
    .join('path')
    .attr('data-party', (party) => party)
    .attr('d', (party) => path(offers.filter(({ by }) => by === party)));

  layer('offers')
    .selectAll('circle')
    .data(offers)
    .join('circle')
    .attr('data-party', ({ by }) => by)
    .attr('cx', ({ round }) => x(round))
    .attr('cy', ({ score }) => y(score))
    .attr('r', 6);

  layer('scores')
    .selectAll('text')
    .data(offers.slice(-2))
    .join('text')
    .attr('x', ({ round }) => x(round))
    .attr('y', ({ score }) => y(score) + (score > 85 ? 22 : -12))
    .text(({ score }) => score.toFixed(0));
}
