// Deploy MilestoneCourt to GenLayer Studio Next (studioDevnet, chain 61997).
// Usage: AGENT_KEY_FILE=/path/to/key node deploy/deploy.mjs
// The key file contains the deployer private key (hex, with or without 0x).
// Never commit a key file to the repo.
import { createClient, createAccount } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const keyFile = process.env.AGENT_KEY_FILE;
if (!keyFile) throw new Error('set AGENT_KEY_FILE to the deployer key file path');
const priv = readFileSync(keyFile, 'utf8').trim();
const account = createAccount(priv.startsWith('0x') ? priv : '0x' + priv);
console.log('deployer', account.address);

const code = readFileSync(join(root, 'contracts', 'milestone_court.py'), 'utf8');
const client = createClient({ chain: studioDevnet, account });
const fees = await client.estimateTransactionFees();
const txHash = await client.deployContract({ code, args: [], fees });
console.log('deploy tx', txHash);
const receipt = await client.waitForTransactionReceipt({
  hash: txHash, waitUntil: 'decided', retries: 60, interval: 5000,
});
const address = receipt?.txDataDecoded?.contractAddress
  || receipt?.data?.contract_address || receipt?.contractAddress;
console.log('receipt status', receipt?.status, 'result', receipt?.result);
console.log('contract', address);

let jobCount = null;
if (address) {
  jobCount = await client.readContract({
    address, functionName: 'job_count', args: [],
  });
  console.log('job_count read:', String(jobCount));
}
writeFileSync(join(root, 'deployment.json'), JSON.stringify({
  network: 'GenLayer Studio Next (studioDevnet)',
  chain_id: 61997,
  rpc: 'https://studio-dev.genlayer.com/api',
  explorer: 'https://explorer-studio-dev.genlayer.com',
  deployer: account.address,
  contract_address: address,
  deploy_tx: txHash,
  receipt_status: receipt?.status ?? null,
  receipt_result: receipt?.result ?? null,
  job_count_read: jobCount === null ? null : String(jobCount),
}, null, 2));
