import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIcsFilename,
  buildItineraryIcs,
  escapeIcsText,
  foldIcsLine,
} from './icsExport.ts';

test('escapeIcsText escapes backslashes, semicolons, commas, and newlines', () => {
  assert.equal(
    escapeIcsText('Meet at A, B; gate\\north\nBring tickets'),
    'Meet at A\\, B\\; gate\\\\north\\nBring tickets',
  );
});

test('foldIcsLine wraps lines longer than 75 UTF-8 octets with CRLF space', () => {
  const longLine = `SUMMARY:${'Kyoto Bamboo Grove '.repeat(8)}`;
  const folded = foldIcsLine(longLine);
  const parts = folded.split('\r\n');
  assert.ok(parts.length >= 2);
  assert.ok(new TextEncoder().encode(parts[0]).length <= 75);
  assert.ok(parts[1].startsWith(' '));
});

test('buildIcsFilename creates a clean kebab-case .ics filename', () => {
  assert.equal(
    buildIcsFilename('Kyoto & Hakone Autumn Trip'),
    'kyoto-hakone-autumn-trip-itinerary.ics',
  );
  assert.equal(buildIcsFilename('   '), 'trip-itinerary.ics');
});

test('buildItineraryIcs exports timed, default-duration, and all-day events with GEO and metadata', () => {
  const ics = buildItineraryIcs(
    {
      tripName: 'Kyoto & Hakone Trip',
      currency: 'USD',
      startDate: '2026-11-14',
      endDate: '2026-11-17',
      milestones: [
        {
          id: 'ms-1',
          date: '2026-11-14',
          time: '09:00',
          endTime: '11:30',
          title: 'Shinkansen, Tokyo -> Kyoto',
          kind: 'departure',
          location: 'Tokyo Station',
          city: 'Tokyo',
          lat: 35.6812,
          lng: 139.7671,
          plannedAmountMinor: 38400,
          notes: 'Car 7; Seats 12A-12D',
        },
        {
          id: 'ms-2',
          date: '2026-11-15',
          time: '23:30',
          title: 'Late Night Ramen Walk',
          kind: 'activity',
        },
        {
          id: 'ms-3',
          date: '2026-11-16',
          title: 'Hakone Onsen Check-in',
          kind: 'lodging',
          location: 'Hakone Gora',
          city: 'Hakone',
        },
      ],
    },
    '2026-11-14',
    '2026-11-17',
    { now: new Date('2026-11-01T12:00:00Z') },
  );

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('VERSION:2.0\r\n'));
  assert.ok(ics.includes('X-WR-CALNAME:Kyoto & Hakone Trip\r\n'));

  // Trip span all-day event (exclusive end date = +1 day)
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261114\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261118\r\n'));
  assert.ok(ics.includes('TRANSP:TRANSPARENT\r\n'));

  // Timed event with explicit endTime, GEO, escaped summary/notes, estimated cost
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(ics.includes('DTSTART:20261114T090000\r\n'));
  assert.ok(ics.includes('DTEND:20261114T113000\r\n'));
  assert.ok(ics.includes('SUMMARY:Shinkansen\\, Tokyo -> Kyoto\r\n'));
  assert.ok(ics.includes('GEO:35.6812;139.7671\r\n'));
  assert.ok(unfolded.includes('Estimated Cost: $384.00'));
  assert.ok(unfolded.includes('Car 7\\; Seats 12A-12D'));

  // Timed event without endTime defaults to +60 min (rolls over midnight cleanly)
  assert.ok(ics.includes('DTSTART:20261115T233000\r\n'));
  assert.ok(ics.includes('DTEND:20261116T003000\r\n'));

  // All-day milestone uses VALUE=DATE with +1 day exclusive DTEND
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261116\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261117\r\n'));
});

test('buildItineraryIcs respects includeTripSpanEvent: false', () => {
  const ics = buildItineraryIcs(
    {
      tripName: 'Weekend Escape',
      currency: 'EUR',
      milestones: [],
    },
    '2026-06-01',
    '2026-06-03',
    { includeTripSpanEvent: false, now: new Date('2026-05-01T00:00:00Z') },
  );
  assert.ok(!ics.includes('BEGIN:VEVENT'));
});
