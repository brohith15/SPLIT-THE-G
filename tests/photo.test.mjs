import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { isWebp, toWebp } from '../lib/photo.js';

test('photos become smaller WebP files with the same shape', async () => {
  const noise = { type: 'gaussian', mean: 128, sigma: 20 };
  const jpeg = await sharp({ create: { width: 780, height: 1080, channels: 3, background: '#000', noise } }).jpeg().toBuffer();
  const webp = await toWebp(jpeg);
  const { width, height } = await sharp(webp).metadata();
  assert.ok(isWebp(webp) && !isWebp(jpeg));
  assert.deepEqual([width, height], [640, 886]);
  assert.ok(webp.length < jpeg.length);
});
