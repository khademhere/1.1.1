import type { RecurringExpense, TripState } from '../types/trip';
import { addDaysIso, syncRecurringExpenses } from '../utils/recurring';

export function createDemoTrip(): TripState {
  const startDate = '2026-11-14';
  const endDate = '2026-11-27'; // 14-day trip (2 weekly cycles)

  const recurringExpenses: RecurringExpense[] = [
    {
      id: 'rec-wifi',
      description: 'Pocket Wi-Fi Rental',
      amountMinor: 2800,
      category: 'other',
      frequency: 'weekly',
      paidById: 'f-noah',
      participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
      splitMode: 'equal',
      active: true,
      tags: ['Trip Essentials'],
    },
  ];

  const manualExpenses: TripState['expenses'] = [
    {
      id: 'exp-1',
      description: 'Gion Machiya Townhouse (3 nights)',
      amountMinor: 72000,
      category: 'lodging',
      paidById: 'f-maya',
      participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
      splitMode: 'equal',
      date: '2026-11-14',
      tags: ['Kyoto Stay'],
      comments: [
        {
          id: 'cmt-seed-1',
          authorId: 'f-maya',
          authorName: 'Maya',
          body: 'Host sent keybox PIN: 4829#. Self check-in opens at 3:00 PM.',
          createdAt: '2026-11-14T11:20:00',
        },
        {
          id: 'cmt-seed-2',
          authorId: 'f-priya',
          authorName: 'Priya',
          body: 'Confirmed luggage drop-off works from noon if our Shinkansen arrives early.',
          createdAt: '2026-11-14T12:05:00',
        },
      ],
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
      tags: ['Kyoto Stay'],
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
      tags: ['Dinner Parties'],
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
      tags: ['Hakone Weekend'],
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
      tags: ['Excursions'],
      comments: [
        {
          id: 'cmt-seed-3',
          authorId: 'f-liam',
          authorName: 'Liam',
          body: 'Split 3 ways — Noah skipped the matcha tasting to visit Tenryu-ji.',
          createdAt: '2026-11-16T15:40:00',
        },
      ],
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
      tags: ['Excursions', 'Hakone Weekend'],
    },
  ];

  return {
    tripName: 'Kyoto & Hakone Autumn Trip',
    currency: 'USD',
    startDate,
    endDate,
    friends: [
      { id: 'f-maya', name: 'Maya' },
      { id: 'f-liam', name: 'Liam' },
      { id: 'f-priya', name: 'Priya' },
      { id: 'f-noah', name: 'Noah' },
    ],
    recurringExpenses,
    expenses: syncRecurringExpenses(
      manualExpenses,
      recurringExpenses,
      startDate,
      endDate,
    ),
  };
}

export function createBlankTrip(): TripState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    tripName: 'Weekend Group Trip',
    currency: 'USD',
    startDate: today,
    endDate: addDaysIso(today, 13),
    friends: [
      { id: 'f-1', name: 'Alex' },
      { id: 'f-2', name: 'Jordan' },
      { id: 'f-3', name: 'Sam' },
    ],
    expenses: [],
    recurringExpenses: [],
  };
}
