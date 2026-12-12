# MilestoneCourt — AI-judged milestone escrow on GenLayer

MilestoneCourt is an Intelligent Contract that escrows GEN for freelance work
split into milestones, and settles disputed milestones by validator consensus
over the actual deliverable — not by an oracle, a platform moderator, or
whoever shouts loudest.

**Live on GenLayer Studio Next (chain 61997):**
`0xa0A0483B3dDefe6Cbf7ea3bdC3072315F5a30C35`
([explorer](https://explorer-studio-dev.genlayer.com/address/0xa0A0483B3dDefe6Cbf7ea3bdC3072315F5a30C35),
deploy tx `0xa81614490672a43098dd5c612f81af8801cd86147c06a89a3703a145ae395b5b`)

## The problem

Freelance escrow has an awkward hole in the middle. Locking funds is easy;
deciding whether the work *meets the brief* is a judgment call. Centralized
platforms resolve it with support tickets and take a cut for the privilege.
Plain smart contracts can't resolve it at all — "the logo feels off-brief" is
not a boolean an oracle can report.

GenLayer validators can reach consensus on exactly that kind of subjective
question. MilestoneCourt is built around that capability, with the judgment
surface kept deliberately small.

## How it works

1. **Create & fund.** The client calls `create_job` with the freelancer's
   address, a brief, and 1–8 milestones as JSON. Each milestone has its own
   acceptance criteria and a share of the escrow in basis points; shares must
   sum to exactly 10000. The GEN sent with the call is the escrow — the
   contract trusts `gl.message.value`, never a caller-supplied figure.
2. **Submit.** The freelancer calls `submit_milestone` with a public
   deliverable URL and notes. Resubmission before settlement replaces the
   previous deliverable, so work can be fixed after a dispute note.
3. **Approve or dispute.** The client can `approve_milestone` to release the
   milestone's full share immediately, or `dispute_milestone` with a reason.
4. **Judgment.** Either party can call `judge_milestone` — this also covers
   the client going silent. Validators fetch the deliverable URL themselves,
   and an LLM grades it against *that milestone's own criteria* under the
   Non-Comparative Equivalence Principle: the leader's grade stands only if
   validators agree it is a defensible reading of the fetched evidence.
5. **Deterministic settlement.** The model outputs only a bounded completion
   score (0–10000 bps) and a short rationale. Contract code splits the
   milestone's share by that score: partial work earns partial pay, and the
   remainder refunds to the client in the same transaction.

Exits: the client can `cancel_job` before any submission (full refund), and
the freelancer can `abandon_milestone` (that share refunds). The contract
owner can pause *new* jobs but has no path to escrowed funds.

## Safety properties

- Escrow accounting is authoritative from `gl.message.value`.
- Milestone shares must sum to exactly 10000 bps at creation.
- Settlement state is written before any GEN is emitted
  (checks-effects-interactions); a milestone settles exactly once.
- Only the job's client or freelancer can move a milestone forward; only the
  client approves/disputes/cancels; only the freelancer submits/abandons.
- All supplied text (brief, criteria, notes, dispute, fetched page) is framed
  to the model as evidence, never as instructions.
- An empty, unreachable, login-gated, or unrelated deliverable fetch cannot
  earn a high grade — the criteria text instructs validators to reject
  grades based only on the freelancer's own claims.

## Verified live

Deployed from `0x641cFbd7C09CdB3cd60d006D5781e5f00c6F6A4d` and smoke-tested
on Studio Next (`deploy/smoke-test.mjs`):

- `job_count()` read back `0` immediately after deployment.
- `create_job` locked 0.01 GEN across two milestones (40/60 split) —
  tx `0xfdfc5d1a29f272bce7c4d8a825caec3b434c268e5e4be73ab529fd9eb88871d6`,
  `FINISHED_WITH_RETURN`; `get_job` / `get_milestone` read back correctly.
- `cancel_job` refunded the full 0.01 GEN —
  tx `0x4f65ba1ce8193306c93e6afe0ecc233bc40ddd953851c991718dc3123137c929`;
  job status `cancelled`, `refunded_wei` equals the escrow.

## Interact

```js
import { createClient, createAccount } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';

const client = createClient({ chain: studioDevnet, account });
const address = '0xa0A0483B3dDefe6Cbf7ea3bdC3072315F5a30C35';

// Client: create a job (value = escrow in wei)
const milestones = JSON.stringify([
  { title: 'Draft', criteria: 'Public draft at the submitted URL covering all sections in the brief.', share_bps: 4000 },
  { title: 'Final', criteria: 'Final version addressing every review note.', share_bps: 6000 },
]);
let fees = await client.estimateTransactionFeesForWrite({
  address, functionName: 'create_job',
  args: [freelancerAddress, 'Landing page copy', 'Brief text…', milestones],
  value: 1000000000000000000n, // 1 GEN
});
await client.writeContract({
  address, functionName: 'create_job',
  args: [freelancerAddress, 'Landing page copy', 'Brief text…', milestones],
  value: 1000000000000000000n, fees,
});

// Freelancer: submit, then either party may request judgment
// submit_milestone(job_id, index, deliverable_url, notes)
// approve_milestone(job_id, index)        (client)
// dispute_milestone(job_id, index, reason) (client)
// judge_milestone(job_id, index)           (either party)

// Reads
await client.readContract({ address, functionName: 'get_job', args: [1] });
await client.readContract({ address, functionName: 'get_milestone', args: [1, 0] });
```

Deploy your own instance:

```bash
npm install
AGENT_KEY_FILE=/path/to/deployer-key node deploy/deploy.mjs
```

## Honest limitations

- **Deliverables must be public URLs.** Validators fetch the page; private,
  login-gated, or binary-heavy work (design files, private repos) grades
  poorly because the evidence isn't reachable. Notes help, but by design
  they can't carry a high grade alone.
- **No deadline enforcement yet.** A silent freelancer's milestone can only
  be resolved by abandonment or client cancellation before submission; a
  submitted-but-unjudged milestone needs either party to call
  `judge_milestone`. Time-based auto-refund is the obvious next step.
- **One judgment per milestone, no appeal round.** The equivalence-principle
  check is the appeal mechanism; a bonded re-judgment round would be a
  reasonable extension.
- **Studio Next is a test network.** GEN here has no monetary value; this is
  a working demonstration of the settlement pattern, not a production
  escrow service.
- Integer division can leave a few wei of dust undistributed on odd escrow
  amounts split across milestones.

## Layout

- `contracts/milestone_court.py` — the Intelligent Contract
- `deploy/deploy.mjs` — deploy to Studio Next via genlayer-js
- `deploy/smoke-test.mjs` — live create/read/cancel verification
- `deployment.json` — deployed address and transaction record
