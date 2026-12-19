import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectCurrencyCandidatesFromSymbol,
  extractJpegExifGps,
  inferCountryFromCoordinates,
  resolveReceiptCurrencyAndLocation,
} from './receiptGeo';

function buildMinimalJpegWithExifGps(opts: {
  lat: number;
  lng: number;
  littleEndian?: boolean;
}): Uint8Array {
  const le = opts.littleEndian ?? false;
  const latRef = opts.lat >= 0 ? 'N' : 'S';
  const lngRef = opts.lng >= 0 ? 'E' : 'W';
  const absLat = Math.abs(opts.lat);
  const absLng = Math.abs(opts.lng);

  const toDms = (deg: number) => {
    const d = Math.floor(deg);
    const mFloat = (deg - d) * 60;
    const m = Math.floor(mFloat);
    const s = Math.round((mFloat - m) * 60 * 1000);
    return [
      [d, 1],
      [m, 1],
      [s, 1000],
    ] as const;
  };

  // Layout inside TIFF header:
  // 0..7: TIFF header (endian + 0x002A + ifd0Offset=8)
  // 8..25: IFD0 (count=1, 1 entry for GPSInfo 0x8825 -> offset 26, nextIfd=0)
  // 26..79: GPS IFD (count=4, 4*12=48 bytes, nextIfd=0 -> end at 80)
  // 80..103: lat rationals (24 bytes)
  // 104..127: lng rationals (24 bytes)
  const tiff = new ArrayBuffer(128);
  const view = new DataView(tiff);

  view.setUint16(0, le ? 0x4949 : 0x4d4d, false);
  view.setUint16(2, 0x002a, le);
  view.setUint32(4, 8, le);

  // IFD0
  view.setUint16(8, 1, le);
  view.setUint16(10, 0x8825, le); // GPSInfo IFD pointer
  view.setUint16(12, 4, le); // LONG
  view.setUint32(14, 1, le);
  view.setUint32(18, 26, le); // offset to GPS IFD
  view.setUint32(22, 0, le);

  // GPS IFD
  view.setUint16(26, 4, le);
  // Entry 0: GPSLatitudeRef (0x0001)
  view.setUint16(28, 0x0001, le);
  view.setUint16(30, 2, le); // ASCII
  view.setUint32(32, 2, le);
  view.setUint8(36, latRef.charCodeAt(0));
  view.setUint8(37, 0);
  // Entry 1: GPSLatitude (0x0002)
  view.setUint16(40, 0x0002, le);
  view.setUint16(42, 5, le); // RATIONAL
  view.setUint32(44, 3, le);
  view.setUint32(48, 80, le);
  // Entry 2: GPSLongitudeRef (0x0003)
  view.setUint16(52, 0x0003, le);
  view.setUint16(54, 2, le); // ASCII
  view.setUint32(56, 2, le);
  view.setUint8(60, lngRef.charCodeAt(0));
  view.setUint8(61, 0);
  // Entry 3: GPSLongitude (0x0004)
  view.setUint16(64, 0x0004, le);
  view.setUint16(66, 5, le); // RATIONAL
  view.setUint32(68, 3, le);
  view.setUint32(72, 104, le);
  view.setUint32(76, 0, le);

  const writeDms = (start: number, dms: readonly (readonly [number, number])[]) => {
    dms.forEach(([num, den], idx) => {
      view.setUint32(start + idx * 8, num, le);
      view.setUint32(start + idx * 8 + 4, den, le);
    });
  };
  writeDms(80, toDms(absLat));
  writeDms(104, toDms(absLng));

  // Wrap in JPEG SOI + APP1 ("Exif\0\0" + tiff) + EOI
  const segmentPayloadLen = 6 + tiff.byteLength;
  const segmentLenField = segmentPayloadLen + 2;
  const out = new Uint8Array(2 + 4 + segmentPayloadLen + 2);
  out[0] = 0xff;
  out[1] = 0xd8;
  out[2] = 0xff;
  out[3] = 0xe1;
  out[4] = (segmentLenField >> 8) & 0xff;
  out[5] = segmentLenField & 0xff;
  out.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6); // Exif\0\0
  out.set(new Uint8Array(tiff), 12);
  out[out.length - 2] = 0xff;
  out[out.length - 1] = 0xd9;
  return out;
}

test('extractJpegExifGps parses big-endian and little-endian GPS coordinates including S/W hemispheres', () => {
  const tokyoBuf = buildMinimalJpegWithExifGps({
    lat: 35.6762,
    lng: 139.6503,
    littleEndian: false,
  });
  const tokyo = extractJpegExifGps(tokyoBuf);
  assert.ok(tokyo);
  assert.equal(tokyo.source, 'exif');
  assert.ok(Math.abs(tokyo.lat - 35.6762) < 0.001);
  assert.ok(Math.abs(tokyo.lng - 139.6503) < 0.001);

  const sydneyBuf = buildMinimalJpegWithExifGps({
    lat: -33.8688,
    lng: 151.2093,
    littleEndian: true,
  });
  const sydney = extractJpegExifGps(sydneyBuf);
  assert.ok(sydney);
  assert.ok(Math.abs(sydney.lat - -33.8688) < 0.001);
  assert.ok(Math.abs(sydney.lng - 151.2093) < 0.001);

  const nycBuf = buildMinimalJpegWithExifGps({
    lat: 40.7128,
    lng: -74.006,
    littleEndian: true,
  });
  const nyc = extractJpegExifGps(nycBuf);
  assert.ok(nyc);
  assert.ok(Math.abs(nyc.lat - 40.7128) < 0.001);
  assert.ok(Math.abs(nyc.lng - -74.006) < 0.001);
});

test('extractJpegExifGps returns null on non-JPEG, empty, or EXIF-less buffers', () => {
  assert.equal(extractJpegExifGps(new Uint8Array([])), null);
  assert.equal(extractJpegExifGps(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(extractJpegExifGps(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), null);
});

test('inferCountryFromCoordinates resolves major travel destinations accurately', () => {
  assert.equal(inferCountryFromCoordinates(35.0116, 135.7681)?.currency, 'JPY');
  assert.equal(inferCountryFromCoordinates(37.5665, 126.978)?.currency, 'KRW');
  assert.equal(inferCountryFromCoordinates(13.7563, 100.5018)?.currency, 'THB');
  assert.equal(inferCountryFromCoordinates(1.3521, 103.8198)?.currency, 'SGD');
  assert.equal(inferCountryFromCoordinates(47.3769, 8.5417)?.currency, 'CHF');
  assert.equal(inferCountryFromCoordinates(48.8566, 2.3522)?.currency, 'EUR');
  assert.equal(inferCountryFromCoordinates(51.5072, -0.1276)?.currency, 'GBP');
  assert.equal(inferCountryFromCoordinates(43.6532, -79.3832)?.currency, 'CAD');
  assert.equal(inferCountryFromCoordinates(40.7128, -74.006)?.currency, 'USD');
  assert.equal(inferCountryFromCoordinates(-33.8688, 151.2093)?.currency, 'AUD');
  assert.equal(inferCountryFromCoordinates(19.4326, -99.1332)?.currency, 'MXN');
});

test('detectCurrencyCandidatesFromSymbol handles specific prefixes before ambiguous symbols', () => {
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('CA$'), ['CAD']);
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('S$'), ['SGD']);
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('¥'), ['JPY', 'CNY']);
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('฿'), ['THB']);
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('€'), ['EUR']);
  assert.deepEqual(detectCurrencyCandidatesFromSymbol('kr'), ['SEK', 'NOK', 'DKK', 'ISK']);
});

test('resolveReceiptCurrencyAndLocation disambiguates ¥ and $ using receipt location or GPS', () => {
  const kyotoYen = resolveReceiptCurrencyAndLocation({
    currencySymbol: '¥',
    detectedLocation: { city: 'Kyoto', country: 'Japan', countryCode: 'JP' },
    fallbackCurrency: 'USD',
  });
  assert.equal(kyotoYen.currencyCode, 'JPY');
  assert.equal(kyotoYen.ledgerCurrency, 'JPY');
  assert.equal(kyotoYen.confidence, 'high');
  assert.equal(kyotoYen.locationLabel, 'Kyoto, Japan');
  assert.equal(kyotoYen.locationSource, 'receipt');

  const shanghaiYuan = resolveReceiptCurrencyAndLocation({
    currencySymbol: '¥',
    geoHint: { lat: 31.2304, lng: 121.4737, source: 'exif' },
    fallbackCurrency: 'USD',
  });
  assert.equal(shanghaiYuan.currencyCode, 'CNY');
  assert.equal(shanghaiYuan.isSupportedLedgerCurrency, false);
  assert.equal(shanghaiYuan.resolutionSource, 'exif-gps');
  assert.equal(shanghaiYuan.locationSource, 'exif');

  const torontoDollar = resolveReceiptCurrencyAndLocation({
    currencySymbol: '$',
    geoHint: { lat: 43.6532, lng: -79.3832, source: 'device' },
    fallbackCurrency: 'USD',
  });
  assert.equal(torontoDollar.currencyCode, 'CAD');
  assert.equal(torontoDollar.ledgerCurrency, 'CAD');
  assert.equal(torontoDollar.resolutionSource, 'device-gps');
  assert.equal(torontoDollar.locationSource, 'device');

  const bangkokGpsOnly = resolveReceiptCurrencyAndLocation({
    geoHint: { lat: 13.7563, lng: 100.5018, source: 'exif' },
    fallbackCurrency: 'USD',
  });
  assert.equal(bangkokGpsOnly.currencyCode, 'THB');
  assert.equal(bangkokGpsOnly.isSupportedLedgerCurrency, false);
  assert.equal(bangkokGpsOnly.resolutionSource, 'exif-gps');

  // Printed explicit ISO code overrides mismatched device GPS
  const zurichReceiptInUs = resolveReceiptCurrencyAndLocation({
    extractedCurrencyCode: 'CHF',
    currencySymbol: 'CHF',
    geoHint: { lat: 40.7128, lng: -74.006, source: 'device' },
    fallbackCurrency: 'USD',
  });
  assert.equal(zurichReceiptInUs.currencyCode, 'CHF');
  assert.equal(zurichReceiptInUs.resolutionSource, 'symbol-and-code');
});
