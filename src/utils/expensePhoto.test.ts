import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_EXPENSE_PHOTO_BYTES,
  estimateDataUrlBytes,
  formatPhotoSizeLabel,
  getPhotoDimensionsFromScale,
  isValidExpensePhotoDataUrl,
} from './expensePhoto';

const SAMPLE_JPEG_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';

test('isValidExpensePhotoDataUrl accepts valid JPEG/PNG/WebP data URLs and rejects invalid or oversized strings', () => {
  assert.equal(isValidExpensePhotoDataUrl(SAMPLE_JPEG_URL), true);
  assert.equal(
    isValidExpensePhotoDataUrl('data:image/png;base64,iVBORw0KGgo='),
    true,
  );
  assert.equal(isValidExpensePhotoDataUrl('https://example.com/photo.jpg'), false);
  assert.equal(isValidExpensePhotoDataUrl('data:text/plain;base64,SGk='), false);
  assert.equal(isValidExpensePhotoDataUrl(''), false);

  const oversizedBase64 = 'A'.repeat(Math.ceil((MAX_EXPENSE_PHOTO_BYTES + 1024) * 4 / 3));
  assert.equal(
    isValidExpensePhotoDataUrl(`data:image/jpeg;base64,${oversizedBase64}`),
    false,
  );
});

test('estimateDataUrlBytes and formatPhotoSizeLabel calculate readable byte sizes', () => {
  assert.equal(estimateDataUrlBytes('data:image/png;base64,SGVsbG8='), 5);
  assert.equal(formatPhotoSizeLabel(0), '0 KB');
  assert.equal(formatPhotoSizeLabel(512), '512 B');
  assert.equal(formatPhotoSizeLabel(49_152), '48 KB');
  assert.equal(formatPhotoSizeLabel(1_258_291), '1.2 MB');
});

test('getPhotoDimensionsFromScale preserves aspect ratio within maxEdge', () => {
  assert.deepEqual(getPhotoDimensionsFromScale(600, 400, 720), {
    width: 600,
    height: 400,
  });
  assert.deepEqual(getPhotoDimensionsFromScale(1440, 1080, 720), {
    width: 720,
    height: 540,
  });
  assert.deepEqual(getPhotoDimensionsFromScale(900, 1800, 720), {
    width: 360,
    height: 720,
  });
});
