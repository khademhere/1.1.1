import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RECAP_CARD_THEMES, buildRecapCardLayout } from './recapCardPng';
import { computeTripRecap } from './tripRecap';
import type { TripState } from '../types/trip';

const sampleTrip: TripState = {
  tripName: 'Kyoto Weekend',
  currency: 'USD',
  startDate: '2026-11-14',
  endDate: '2026-11-16',
  budgetLimitMinor: 100000,
  friends: [
    { id: 'f1', name: 'Maya' },
    { id: 'f2', name: 'Liam' },
  ],
  expenses: [
    {
      id: 'e1',
      description: 'Machiya Stay',
      amountMinor: 60000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e2',
      description: 'Deposit Return',
      amountMinor: 10000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
      isRefund: true,
    },
  ],
};

describe('recapCardPng', () => {
  it('provides three distinct card themes', () => {
    assert.deepEqual(Object.keys(RECAP_CARD_THEMES), [
      'classic',
      'midnight',
      'paper',
    ]);
  });

  it('builds layout with highlights, budget banner, and refund banner', () => {
    const recap = computeTripRecap(sampleTrip);
    const layout = buildRecapCardLayout(recap);
    assert.equal(layout.width, 1080);
    assert.ok(layout.height > 800);
    assert.equal(layout.highlights.length, 3);
    assert.match(layout.budgetBannerText ?? '', /50\.0%|under cap/i);
    assert.match(layout.refundBannerText ?? '', /\$100\.00.*1 credit/);
    assert.match(layout.footerLine, /Wayfare Split/);
  });

  it('omits refund banner when no refunds exist', () => {
    const recap = computeTripRecap({
      ...sampleTrip,
      expenses: [sampleTrip.expenses[0]],
    });
    const layout = buildRecapCardLayout(recap);
    assert.equal(layout.refundBannerText, null);
  });
});
