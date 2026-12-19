import type { Handshake, MoveRequest } from '@negotiation/shared/protocol';
import { ISSUE_IDS } from '@negotiation/shared/terms';
import { z } from 'zod';

/** Shape only. Whether a well-formed move is legal right now is the domain's decision. */
export const moveRequestSchema = z.strictObject({
  id: z.uuid(),
  move: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('propose'),
      terms: z.record(z.enum(ISSUE_IDS), z.number()),
    }),
    z.strictObject({ type: z.literal('accept') }),
    z.strictObject({ type: z.literal('walk_away') }),
  ]),
}) satisfies z.ZodType<MoveRequest>;

export const handshakeSchema = z.object({
  tableId: z.string().regex(/^[a-z0-9-]{4,64}$/),
  seatToken: z.uuid(),
}) satisfies z.ZodType<Handshake>;
