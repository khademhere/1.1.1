import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatDualClockSnapshot,
  formatOffsetDifferenceLabel,
  formatUtcOffsetLabel,
  getTimezoneOffsetMinutes,
  guessDestinationTimezone,
  isValidIanaTimezone,
} from './timezoneClock';
import type { TripState } from '../types/trip';

describe('timezoneClock', () => {
  it('validates IANA timezones accurately', () => {
    assert.equal(isValidIanaTimezone('Asia/Tokyo'), true);
    assert.equal(isValidIanaTimezone('America/New_York'), true);
    assert.equal(isValidIanaTimezone('Invalid/Not_A_Zone'), false);
  });

  it('guesses destination timezone from trip name and milestone cities', () => {
    const kyotoTrip: TripState = {
      tripName: 'Kyoto & Hakone Autumn Trip',
      currency: 'USD',
      friends: [],
      expenses: [],
    };
    assert.equal(guessDestinationTimezone(kyotoTrip), 'Asia/Tokyo');

    const lisbonTrip: TripState = {
      tripName: 'Summer Coast Escape',
      currency: 'EUR',
      friends: [],
      expenses: [],
      milestones: [{ id: 'm1', date: '2026-07-01', title: 'Arrive', kind: 'departure', city: 'Lisbon' }],
    };
    assert.equal(guessDestinationTimezone(lisbonTrip), 'Europe/Lisbon');
  });

  it('computes exact UTC offsets and difference labels including half-hour zones', () => {
    const sample = new Date('2026-01-15T12:00:00Z');
    assert.equal(getTimezoneOffsetMinutes('Asia/Tokyo', sample), 540);
    assert.equal(getTimezoneOffsetMinutes('Asia/Kolkata', sample), 330);
    assert.equal(formatUtcOffsetLabel(540), 'GMT+9');
    assert.equal(formatUtcOffsetLabel(330), 'GMT+5:30');
    assert.equal(formatOffsetDifferenceLabel(840), '+14h ahead');
    assert.equal(formatOffsetDifferenceLabel(-300), '-5h behind');
    assert.equal(formatOffsetDifferenceLabel(0), 'Same time');
  });

  it('formats dual clock snapshots with day shift and quiet-hours detection', () => {
    // 2026-01-15 20:00 UTC => New York 15:00 (afternoon), Tokyo 2026-01-16 05:00 (+1 day, quiet hours)
    const sample = new Date('2026-01-15T20:00:00Z');
    const snap = formatDualClockSnapshot(sample, 'America/New_York', 'Asia/Tokyo', true);
    assert.equal(snap.offsetDiffMinutes, 840);
    assert.equal(snap.offsetDiffLabel, '+14h ahead');
    assert.equal(snap.dayShiftLabel, '+1 day');
    assert.equal(snap.home.dayPeriod, 'afternoon');
    assert.equal(snap.home.isQuietHours, false);
    assert.equal(snap.dest.isQuietHours, true);
    assert.equal(snap.home.timeText, '15:00');
    assert.equal(snap.dest.timeText, '05:00');
  });
});
