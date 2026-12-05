import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { query } from './helpers/database.js';

const directory = await mkdtemp(path.join(os.tmpdir(), 'proxy-wallet-'));
const dataFile = path.join(directory, 'state.json');
process.env.DATA_FILE = dataFile;
const store = await import('../src/store.js');
const balance = async (username) => (await store.getClient(username)).balanceMicros;

const GIB = 1024 ** 3;
const password = 'wallet test password 1';

test.after(() => rm(directory, { recursive: true, force: true }));

test('credits and fixed-price holds are exact and all-or-nothing', async () => {
  await store.createClient('wallet-a', password, 0);
  assert.equal((await store.getClient('wallet-a')).balanceMicros, 0);
  assert.equal((await store.creditWallet('wallet-a', 2_000)).balanceMicros, 2_000);

  assert.equal(await store.reserveFunds('wallet-a', 800), true);
  assert.equal(await store.reserveFunds('wallet-a', 800), true);
  // 400 left: a third 800 hold must fail without touching the balance.
  assert.equal(await store.reserveFunds('wallet-a', 800), false);
  assert.equal((await store.getClient('wallet-a')).balanceMicros, 400);

  await store.releaseFunds('wallet-a', 800);
  assert.equal((await store.getClient('wallet-a')).balanceMicros, 1_200);
  await assert.rejects(store.creditWallet('wallet-a', 0), /positive integer/);
  await assert.rejects(store.creditWallet('nobody', 5), /Unknown client/);
});

test('concurrent holds never overspend the balance', async () => {
  await store.createClient('wallet-b', password, 0);
  await store.creditWallet('wallet-b', 10_000);
  const results = await Promise.all(Array.from({ length: 50 }, () => store.reserveFunds('wallet-b', 800)));
  assert.equal(results.filter(Boolean).length, 12);
  assert.equal((await store.getClient('wallet-b')).balanceMicros, 10_000 - 12 * 800);
});

test('disabled accounts cannot spend', async () => {
  await store.createClient('wallet-c', password, GIB);
  await store.creditWallet('wallet-c', 5_000);
  await store.setEnabled('wallet-c', false);
  assert.equal(await store.reserveFunds('wallet-c', 800), false);
  assert.deepEqual(await store.reserveTraffic('wallet-c', 1_000, { pricePerGbMicros: 1_500_000 }), { bytes: 0, quotaBytes: 0, walletBytes: 0 });
});

test('traffic uses prepaid GB first, then the wallet at the per-GB price', async () => {
  await store.createClient('wallet-d', password, 1_000);
  await store.creditWallet('wallet-d', 1_500_000); // $1.50 = exactly 1 GiB at $1.50/GB
  const price = 1_500_000;

  const first = await store.reserveTraffic('wallet-d', 4_000, { pricePerGbMicros: price });
  assert.deepEqual(first, { bytes: 4_000, quotaBytes: 1_000, walletBytes: 3_000 });
  const client = await store.getClient('wallet-d');
  assert.equal(client.remainingBytes, 0);
  assert.equal(client.balanceMicros, 1_500_000 - Math.ceil((3_000 * price) / GIB));

  // Returning the unused part goes back to the same sources; refunds round down.
  await store.releaseTraffic('wallet-d', { quotaBytes: 1_000, walletBytes: 3_000, pricePerGbMicros: price });
  const after = await store.getClient('wallet-d');
  assert.equal(after.remainingBytes, 1_000);
  assert.ok(after.balanceMicros <= 1_500_000 && after.balanceMicros >= 1_500_000 - 1);
});

test('mobile traffic can be kept off prepaid residential GB', async () => {
  await store.createClient('wallet-e', password, 10_000);
  await store.creditWallet('wallet-e', 2_500_000);
  const reserved = await store.reserveTraffic('wallet-e', 2_000, { pricePerGbMicros: 2_500_000, allowQuota: false });
  assert.deepEqual(reserved, { bytes: 2_000, quotaBytes: 0, walletBytes: 2_000 });
  assert.equal((await store.getClient('wallet-e')).remainingBytes, 10_000);
});

test('traffic stops when both prepaid GB and wallet are empty', async () => {
  await store.createClient('wallet-f', password, 0);
  assert.deepEqual(await store.reserveTraffic('wallet-f', 5_000, { pricePerGbMicros: 1_500_000 }), { bytes: 0, quotaBytes: 0, walletBytes: 0 });
  // A balance too small for a single byte buys nothing rather than going negative.
  await store.creditWallet('wallet-f', 1);
  const tiny = await store.reserveTraffic('wallet-f', 5_000, { pricePerGbMicros: 1_500_000 });
  assert.equal(tiny.walletBytes <= 715, true); // 1 micro buys at most ~715 bytes at $1.50/GiB
  assert.ok((await store.getClient('wallet-f')).balanceMicros >= 0);
});

test('wallet debits survive a restart through the journal', async () => {
  await store.createClient('wallet-g', password, 0);
  await store.creditWallet('wallet-g', 9_000);
  await store.reserveFunds('wallet-g', 800);
  await store.reserveFunds('wallet-g', 800);
  await store.releaseFunds('wallet-g', 800);
  // A fresh module instance reloads the snapshot and replays the journal from disk.
  const reloaded = await import(`../src/store.js?reload=${Date.now()}`);
  assert.equal((await reloaded.getClient('wallet-g')).balanceMicros, 9_000 - 800);
});

// Regression: an unlocker request reserves its price and refunds it in a `finally`.
// That `finally` never runs if the process stops first, and shutdown waits 10 seconds
// while a request may run for eight minutes — so the customer's money just vanished.
// A recorded hold makes the next startup give it back.
test('a hold left behind by a dead process is refunded at startup, exactly once', async () => {
  const username = 'hold-recovery';
  await store.createClient(username, 'hold recovery password', 0);
  await store.creditWallet(username, 10_000);

  // A request starts and takes its price.
  const holdId = crypto.randomUUID();
  assert.equal(await store.reserveFunds(username, 800, { holdId, reason: 'unlock' }), true);
  assert.equal(await balance(username), 9_200);
  const { rows: held } = await query('SELECT micros, reason FROM wallet_holds WHERE hold_id = $1', [holdId]);
  assert.equal(held.length, 1);
  assert.equal(Number(held[0].micros), 800);

  // The process dies here. The next one refunds whatever was still held.
  const recovered = await store.releaseOrphanedHolds();
  assert.deepEqual([recovered.holds, recovered.micros], [1, 800]);
  assert.equal(await balance(username), 10_000);

  // Running recovery again must not credit a second time.
  assert.deepEqual(await store.releaseOrphanedHolds(), { holds: 0, micros: 0 });
  assert.equal(await balance(username), 10_000);

  // And a late refund for a hold that recovery already settled is a no-op, so the
  // request finishing after recovery cannot double-credit either.
  await store.releaseFunds(username, 800, { holdId });
  assert.equal(await balance(username), 10_000);
});

test('a hold is dropped when the money is earned, so startup never refunds it', async () => {
  const username = 'hold-settled';
  await store.createClient(username, 'hold settled password', 0);
  await store.creditWallet(username, 5_000);

  const holdId = crypto.randomUUID();
  assert.equal(await store.reserveFunds(username, 1_200, { holdId }), true);
  await store.settleHold(holdId);
  assert.equal(await balance(username), 3_800);

  assert.deepEqual(await store.releaseOrphanedHolds(), { holds: 0, micros: 0 });
  assert.equal(await balance(username), 3_800, 'earned money must stay earned across a restart');
});

test('a hold is only recorded when the balance actually covered it', async () => {
  const username = 'hold-broke';
  await store.createClient(username, 'hold broke password', 0);
  await store.creditWallet(username, 100);

  const holdId = crypto.randomUUID();
  assert.equal(await store.reserveFunds(username, 900, { holdId }), false);
  const { rows } = await query('SELECT 1 FROM wallet_holds WHERE hold_id = $1', [holdId]);
  assert.equal(rows.length, 0, 'a refused reservation must not leave a hold to refund');
  assert.equal(await balance(username), 100);
});
