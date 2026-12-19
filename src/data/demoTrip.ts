import type {
  ChecklistItem,
  RecurringExpense,
  TripMilestone,
  TripPoll,
  TripState,
} from '../types/trip';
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

  const checklist: ChecklistItem[] = [
    {
      id: 'chk-1',
      title: 'Compact umbrellas & packable rain shells',
      category: 'packing',
      assignedToId: 'f-maya',
      completed: false,
      createdAt: '2026-11-12T09:00:00Z',
    },
    {
      id: 'chk-2',
      title: 'Reserve Hakone Ryokan dinner & private onsen slot',
      category: 'activity',
      assignedToId: 'f-maya',
      completed: false,
      createdAt: '2026-11-12T09:15:00Z',
    },
    {
      id: 'chk-3',
      title: 'Withdraw shared Yen cash envelope for shrines',
      category: 'packing',
      completed: false,
      createdAt: '2026-11-12T09:30:00Z',
    },
    {
      id: 'chk-4',
      title: 'JR Pass vouchers & Apple Wallet Suica cards',
      category: 'packing',
      assignedToId: 'f-liam',
      completed: true,
      createdAt: '2026-11-11T16:00:00Z',
    },
    {
      id: 'chk-5',
      title: '20,000mAh power bank & multi-port USB-C hub',
      category: 'packing',
      assignedToId: 'f-noah',
      completed: true,
      createdAt: '2026-11-11T17:10:00Z',
    },
    {
      id: 'chk-6',
      title: 'Confirm Arashiyama bamboo grove e-bike pickup',
      category: 'activity',
      assignedToId: 'f-priya',
      completed: true,
      createdAt: '2026-11-11T18:00:00Z',
    },
  ];

  const milestones: TripMilestone[] = [
    {
      id: 'ms-1',
      date: '2026-11-14',
      time: '09:15',
      title: 'Shinkansen departs Tokyo Station for Kyoto',
      kind: 'departure',
      location: 'Tokyo → Kyoto',
    },
    {
      id: 'ms-2',
      date: '2026-11-14',
      time: '15:00',
      title: 'Check-in at Gion Machiya Townhouse',
      kind: 'lodging',
      location: 'Gion, Kyoto',
    },
    {
      id: 'ms-3',
      date: '2026-11-15',
      time: '19:30',
      title: 'Pontocho Alley Izakaya group dinner',
      kind: 'activity',
      location: 'Pontocho Alley',
    },
    {
      id: 'ms-4',
      date: '2026-11-16',
      time: '08:45',
      title: 'Arashiyama Bamboo Grove cycling & matcha',
      kind: 'activity',
      location: 'Arashiyama',
    },
    {
      id: 'ms-5',
      date: '2026-11-16',
      time: '16:00',
      title: 'Check-in at Hakone Onsen Ryokan',
      kind: 'lodging',
      location: 'Hakone',
    },
    {
      id: 'ms-6',
      date: '2026-11-17',
      time: '10:15',
      title: 'Hakone Ropeway & Lake Ashi cruise',
      kind: 'activity',
      location: 'Owakudani',
    },
    {
      id: 'ms-7',
      date: '2026-11-27',
      time: '14:00',
      title: 'Airport express & return flight departure',
      kind: 'departure',
      location: 'Tokyo Haneda',
    },
  ];

  const polls: TripPoll[] = [
    {
      id: 'poll-1',
      question: 'Which morning excursion should we prioritize in Kyoto?',
      category: 'activity',
      allowMultiple: true,
      closed: false,
      createdById: 'f-maya',
      createdAt: '2026-11-12T10:15:00Z',
      options: [
        {
          id: 'opt-act-1',
          label: 'Fushimi Inari sunrise summit hike',
          detail: '06:30 start · beats tour crowds',
          voterIds: ['f-maya', 'f-priya', 'f-liam'],
        },
        {
          id: 'opt-act-2',
          label: 'Philosopher’s Path & Nanzen-ji walk',
          detail: 'Flat canal trail · autumn maples',
          voterIds: ['f-maya', 'f-noah'],
        },
        {
          id: 'opt-act-3',
          label: 'Uji green tea tasting & Byodoin Temple',
          detail: 'Half-day JR Nara Line trip',
          voterIds: ['f-priya'],
        },
      ],
    },
    {
      id: 'poll-2',
      question: 'Where should we book our final Kyoto group dinner?',
      category: 'restaurant',
      allowMultiple: false,
      closed: false,
      createdById: 'f-priya',
      createdAt: '2026-11-12T12:40:00Z',
      options: [
        {
          id: 'opt-rest-1',
          label: 'Gion Karyo seasonal kaiseki',
          detail: '¥9,500 pp · private tatami room',
          voterIds: ['f-maya', 'f-priya'],
        },
        {
          id: 'opt-rest-2',
          label: 'Kichi Kichi Omurice & Pontocho',
          detail: 'Casual · walk-in counter seating',
          voterIds: ['f-liam'],
        },
        {
          id: 'opt-rest-3',
          label: 'Nishiki Charcoal Yakitori',
          detail: 'Shared plates · vegetarian skewers',
          voterIds: [],
        },
      ],
    },
    {
      id: 'poll-3',
      question: 'Best window for our Hakone side trip & Tokyo return?',
      category: 'dates',
      allowMultiple: false,
      closed: false,
      createdById: 'f-liam',
      createdAt: '2026-11-11T19:00:00Z',
      options: [
        {
          id: 'opt-date-1',
          label: 'Nov 16 – Nov 18 (Mon–Wed)',
          detail: 'Lower weekday ryokan rates',
          voterIds: ['f-maya', 'f-liam', 'f-priya'],
        },
        {
          id: 'opt-date-2',
          label: 'Nov 20 – Nov 22 (Fri–Sun)',
          detail: 'More time in Kyoto first',
          voterIds: ['f-noah'],
        },
      ],
    },
  ];

  return {
    tripName: 'Kyoto & Hakone Autumn Trip',
    currency: 'USD',
    startDate,
    endDate,
    budgetLimitMinor: 240000,
    categoryBudgets: {
      lodging: 130000,
      meals: 35000,
      transit: 55000,
      other: 20000,
    },
    friends: [
      { id: 'f-maya', name: 'Maya' },
      { id: 'f-liam', name: 'Liam' },
      { id: 'f-priya', name: 'Priya' },
      { id: 'f-noah', name: 'Noah' },
    ],
    recurringExpenses,
    splitPresets: [
      {
        id: 'preset-all-equal',
        name: 'All 4 Equal',
        participantIds: ['f-maya', 'f-liam', 'f-priya', 'f-noah'],
        splitMode: 'equal',
      },
      {
        id: 'preset-trio-no-noah',
        name: 'Kyoto Trio (no Noah)',
        category: 'meals',
        participantIds: ['f-maya', 'f-liam', 'f-priya'],
        splitMode: 'equal',
      },
    ],
    checklist,
    milestones,
    memoryPhotos: [],
    polls,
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
    checklist: [],
    milestones: [],
    memoryPhotos: [],
    polls: [],
  };
}
