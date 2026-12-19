# Negotiation table

A two-player negotiation in real time. A buyer and a seller settle the price, delivery and warranty
of a supply contract. Each side has a confidential brief: how much every issue matters to it, and the
score below which it should walk away. The screen shows how far apart the sides are on each issue and
what every offer is worth to you.

Code sample written in December 2026 for a Senior Full-Stack Angular application, built with Claude
Code. It is not a product and not an extract from past work.

## Run it

Node 22.22.3 or later in the 22 line (`.nvmrc`), 24.15 or later in the 24 line, or 26.

```sh
npm ci
npm run dev:server   # port 3000; SERVER_PORT changes it for both commands
npm run dev:web      # http://localhost:4200
```

Create a table on the first page and open the two invitations in two tabs.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Where to look first

- [`server/src/domain/negotiation.ts`](server/src/domain/negotiation.ts): all the rules of the game
  in one pure function, including what happens when the same move arrives twice.
- [`server/test/gateway.test.ts`](server/test/gateway.test.ts): two real clients play to an
  agreement while the test records all traffic and looks for the secrets of the other side.
- [`web/src/app/table/table-page.ts`](web/src/app/table/table-page.ts): the socket as an RxJS
  stream, everything on screen derived from its last snapshot with signals.
- [`web/src/app/table/concession-chart.ts`](web/src/app/table/concession-chart.ts) and
  [`draw-concession-chart.ts`](web/src/app/table/draw-concession-chart.ts): Angular owns the
  element and the timing, D3 owns the scales and the nodes inside.

## Decisions

- **One side never receives the brief of the other.** `viewFor` is the only way table state leaves
  the server. Briefs are drawn per table, independently for each side, so neither another table nor
  your own brief tells you anything about your opponent.
- **The chart shows only your own valuation.** Plotting the utility of both sides is the obvious
  chart, but a few offers with the opponent's scores next to them are enough to solve for the
  opponent's weights.
- **A seat opens to its invitation and stays with the first client that used it.** The secret
  travels in the URL fragment, which browsers do not send to servers. Every refusal reads the same,
  so it does not reveal whether a table exists.
- **Moves are delivered at least once and played once.** The client repeats a move under the same id
  until it is answered, and the domain recognises the repeat.
- **State goes out as full snapshots.** A client that missed ten updates needs only the next one.
- **Offers below your own walk-away score are allowed, with a warning.** Making that mistake is part
  of what a negotiation exercise teaches.
- **The server runs from its TypeScript sources.** Node strips the types, `tsc` only checks them.

## Left out on purpose

- Storage is in memory behind the `TableStore` interface; PostgreSQL is a deliberate cut.
- Anyone can create a table. Only the capacity (1000 tables) and the lifetime of idle ones (two
  hours) bound that; a real service needs a host login and a rate limit here.
- There are no user accounts, no deployment setup, no round limit and no dark theme.

## License

[MIT](LICENSE)
