import type { TripState } from '../types/trip';

export function createDemoTrip(): TripState {
  return {
    tripName: 'Kyoto & Hakone Autumn Trip',
    currency: 'USD',
    friends: [
      { id: 'f-maya', name: 'Maya' },
      { id: 'f-liam', name: 'Liam' },
      { id: 'f-priya', name: 'Priya' },
      { id: 'f-noah', name: 'Noah' },
    ],
    expenses: [
      {
        id: 'exp-1',
        description: 'Gion Machiya Townhouse (3 nights)',
        amountMinor: 72000,
        category: 'lodging',
        paidById: 'f-maya',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
        date: '2026-11-14',
      },
      {
        id: 'exp-2',
        description: 'Shinkansen Tokyo → Kyoto',
        amountMinor: 38400,
        category: 'transit',
        paidById: 'f-liam',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
        date: '2026-11-14',
      },
      {
        id: 'exp-3',
        description: 'Pontocho Alley Izakaya Dinner',
        amountMinor: 16800,
        category: 'meals',
        paidById: 'f-priya',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
        date: '2026-11-15',
      },
      {
        id: 'exp-4',
        description: 'Hakone Onsen Ryokan (1 night)',
        amountMinor: 54000,
        category: 'lodging',
        paidById: 'f-maya',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
        date: '2026-11-16',
      },
      {
        id: 'exp-5',
        description: 'Arashiyama Bamboo Grove Bike & Tea',
        amountMinor: 7500,
        category: 'meals',
        paidById: 'f-liam',
        participantIds: ['f-maya', 'f-liam', 'f-priya'],
        splitMode: 'equal',
        date: '2026-11-16',
      },
      {
        id: 'exp-6',
        description: 'Hakone Freepass & Ropeway',
        amountMinor: 11200,
        category: 'transit',
        paidById: 'f-noah',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
        date: '2026-11-17',
      },
    ],
    categoryBudgets: {
      lodging: 140000, // $1,400.00 (at 90% -> near limit)
      meals: 22000,    // $220.00 (at 110% -> over limit)
      transit: 70000,  // $700.00 (at 71% -> on track)
      other: 15000,    // $150.00 (at 0% -> on track)
    },
  };
}

export function createBlankTrip(): TripState {
  return {
    tripName: 'Weekend Group Trip',
    currency: 'USD',
    friends: [
      { id: 'f-1', name: 'Alex' },
      { id: 'f-2', name: 'Jordan' },
      { id: 'f-3', name: 'Sam' },
    ],
    expenses: [],
  };
}
