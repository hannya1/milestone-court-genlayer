// Live smoke test: create a 0.01 GEN job, read it back, cancel for refund.
import { createClient, createAccount } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { readFileSync } from 'fs';

const priv = readFileSync(process.env.HOME + '/workspace/genlayer/agent-wallet-key', 'utf8').trim();
const account = createAccount(priv.startsWith('0x') ? priv : '0x' + priv);
const client = createClient({ chain: studioDevnet, account });
const address = '0xa0A0483B3dDefe6Cbf7ea3bdC3072315F5a30C35';

async function write(functionName, args, value = 0n) {
  const fees = await client.estimateTransactionFeesForWrite({ address, functionName, args, value });
  const hash = await client.writeContract({ address, functionName, args, value, fees });
  const receipt = await client.waitForTransactionReceipt({ hash, waitUntil: 'decided', retries: 60, interval: 5000 });
  const tx = await client.getTransaction({ hash });
  console.log(functionName, 'tx', hash, 'exec', tx.txExecutionResultName);
  return { hash, receipt, tx };
}

const milestones = JSON.stringify([
  { title: 'Draft', criteria: 'A public draft exists at the submitted URL.', share_bps: 4000 },
  { title: 'Final', criteria: 'Final version addresses review notes.', share_bps: 6000 },
]);
await write('create_job', [
  '0x9ac9ba8fe3036037370dc17b24db9256b3e71c1f',
  'Smoke test job',
  'Verify escrow creation and refund paths on Studio Next.',
  milestones,
], 10000000000000000n); // 0.01 GEN

const job = await client.readContract({ address, functionName: 'get_job', args: [1] });
console.log('get_job(1):', JSON.stringify(job, (k, v) => typeof v === 'bigint' ? v.toString() : v));
const m0 = await client.readContract({ address, functionName: 'get_milestone', args: [1, 0] });
console.log('get_milestone(1,0):', JSON.stringify(m0, (k, v) => typeof v === 'bigint' ? v.toString() : v));

await write('cancel_job', [1]);
const after = await client.readContract({ address, functionName: 'get_job', args: [1] });
console.log('after cancel:', JSON.stringify(after, (k, v) => typeof v === 'bigint' ? v.toString() : v));
