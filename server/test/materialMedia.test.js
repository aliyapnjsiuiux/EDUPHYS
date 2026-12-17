import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  hasValidMediaSignature,
  parseMaterialMedia,
  publicMaterialMedia,
  validateMediaDescription,
} from '../src/services/materialMedia.js';

test('media signature validation accepts supported file headers and rejects mismatches', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'eduphys-media-'));
  context.after(() => rm(directory, { recursive: true, force: true }));

  const signatures = [
    ['image.jpg', Buffer.from([0xff, 0xd8, 0xff, 0x00]), 'image/jpeg', true],
    ['image.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png', true],
    ['sound.mp3', Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000'), 'audio/mpeg', true],
    ['movie.mp4', Buffer.from('\u0000\u0000\u0000\u0018ftypmp42'), 'video/mp4', true],
    ['fake.png', Buffer.from('not a png'), 'image/png', false],
  ];

  for (const [filename, contents, mimeType, expected] of signatures) {
    const path = join(directory, filename);
    await writeFile(path, contents);
    assert.equal(await hasValidMediaSignature(path, mimeType), expected, filename);
  }
});

test('image alt text and video captions are mandatory', () => {
  const image = validateMediaDescription(
    { mimetype: 'image/png', originalname: 'diagram.png', size: 12, filename: 'file.png' },
    { altText: '' },
  );
  assert.match(image.error, /teks alternatif/);

  const video = validateMediaDescription(
    { mimetype: 'video/mp4', originalname: 'lesson.mp4', size: 12, filename: 'file.mp4' },
    { caption: '' },
  );
  assert.match(video.error, /takarir/);
});

test('media metadata parsing returns public fields without storage paths', () => {
  const stored = [{
    id: '00000000-0000-4000-8000-000000000000',
    type: 'image',
    mimeType: 'image/png',
    displayName: 'diagram.png',
    size: 20,
    altText: 'Lintasan benda',
    caption: '',
    storageName: '00000000-0000-4000-8000-000000000001.png',
  }];
  const parsed = parseMaterialMedia(JSON.stringify(stored));
  assert.equal(parsed.length, 1);
  assert.equal(publicMaterialMedia(parsed)[0].altText, 'Lintasan benda');
  assert.equal(Object.hasOwn(publicMaterialMedia(parsed)[0], 'storageName'), false);
});
