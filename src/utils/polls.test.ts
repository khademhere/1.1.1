import test from 'node:test';
import assert from 'node:assert/strict';
import type { TripPoll } from '../types/trip';
import {
  addOptionToPoll,
  computePollResults,
  computePollsSummary,
  filterPolls,
  hasFriendVotedInPoll,
  normalizePolls,
  pruneDeletedFriendFromPolls,
  removeOptionFromPoll,
  togglePollVote,
  validateNewPollInput,
  validateNewPollOption,
} from './polls';

const sampleFriends = new Set(['f-maya', 'f-liam', 'f-priya', 'f-noah']);

function makePoll(overrides: Partial<TripPoll> = {}): TripPoll {
  return {
    id: 'poll-1',
    question: 'Which dinner spot in Gion?',
    category: 'restaurant',
    allowMultiple: false,
    closed: false,
    createdById: 'f-maya',
    createdAt: '2026-11-12T10:00:00Z',
    options: [
      { id: 'opt-1', label: 'Pontocho Kappo', voterIds: ['f-maya'] },
      { id: 'opt-2', label: 'Gion Ramen Lab', voterIds: ['f-liam', 'f-priya'] },
      { id: 'opt-3', label: 'Nishiki Izakaya', voterIds: [] },
    ],
    ...overrides,
  };
}

test('single-choice togglePollVote switches votes and unvotes on repeat click', () => {
  const poll = makePoll();

  // Maya switches from opt-1 to opt-2
  const switched = togglePollVote(poll, 'opt-2', 'f-maya');
  assert.deepEqual(switched.options[0].voterIds, []);
  assert.deepEqual(switched.options[1].voterIds, ['f-liam', 'f-priya', 'f-maya']);

  // Maya clicks opt-2 again to clear her vote
  const unvoted = togglePollVote(switched, 'opt-2', 'f-maya');
  assert.deepEqual(unvoted.options[1].voterIds, ['f-liam', 'f-priya']);
});

test('multi-choice togglePollVote allows approving multiple options and blocks closed polls', () => {
  const multiPoll = makePoll({ allowMultiple: true });
  const votedSecond = togglePollVote(multiPoll, 'opt-3', 'f-maya');
  assert.deepEqual(votedSecond.options[0].voterIds, ['f-maya']);
  assert.deepEqual(votedSecond.options[2].voterIds, ['f-maya']);

  const closedPoll = makePoll({ closed: true });
  const blocked = togglePollVote(closedPoll, 'opt-3', 'f-noah');
  assert.deepEqual(blocked, closedPoll);
});

test('computePollResults calculates participation, percentages, leading option, and ties', () => {
  const poll = makePoll();
  const summary = computePollResults(poll, sampleFriends);

  assert.equal(summary.totalVotes, 3);
  assert.equal(summary.participationCount, 3);
  assert.equal(summary.memberCount, 4);
  assert.equal(summary.participationPercent, 75);
  assert.equal(summary.leadingCount, 2);
  assert.equal(summary.isTie, false);
  assert.deepEqual(summary.winningOptionIds, ['opt-2']);
  assert.equal(summary.options[1].percentOfVoters, 67);
  assert.equal(summary.options[1].isLeading, true);

  // Noah votes for opt-1 -> 2 vs 2 tie
  const tiedPoll = togglePollVote(poll, 'opt-1', 'f-noah');
  const tiedSummary = computePollResults(tiedPoll, sampleFriends);
  assert.equal(tiedSummary.isTie, true);
  assert.deepEqual(tiedSummary.winningOptionIds, ['opt-1', 'opt-2']);
});

test('validateNewPollInput and option management enforce duplicates and minimum 2 options', () => {
  const emptyQuestion = validateNewPollInput('   ', [
    { label: 'A' },
    { label: 'B' },
  ]);
  assert.equal(emptyQuestion.ok, false);

  const duplicateOpt = validateNewPollInput('Dinner?', [
    { label: 'Ramen' },
    { label: 'ramen' },
  ]);
  assert.equal(duplicateOpt.ok, false);

  const tooFew = validateNewPollInput('Dinner?', [{ label: 'Ramen' }, { label: '  ' }]);
  assert.equal(tooFew.ok, false);

  const valid = validateNewPollInput('  Dinner?  ', [
    { label: ' Ramen ', detail: ' ¥1,500 ' },
    { label: 'Sushi' },
  ]);
  assert.equal(valid.ok, true);

  const poll = makePoll();
  assert.equal(validateNewPollOption(poll, 'pontocho kappo').ok, false);
  const withAdded = addOptionToPoll(poll, 'opt-4', 'Tofu Kaiseki', 'Vegetarian friendly');
  assert.equal(withAdded.options.length, 4);
  assert.equal(withAdded.options[3].detail, 'Vegetarian friendly');

  const trimmed = removeOptionFromPoll(removeOptionFromPoll(withAdded, 'opt-4'), 'opt-3');
  assert.equal(trimmed.options.length, 2);
  // Cannot drop below 2 options
  const guardMin = removeOptionFromPoll(trimmed, 'opt-2');
  assert.equal(guardMin.options.length, 2);
});

test('filterPolls, summary, pruning deleted friends, and normalizePolls handle edge cases', () => {
  const p1 = makePoll({ id: 'p1', category: 'restaurant', closed: false });
  const p2 = makePoll({
    id: 'p2',
    category: 'activity',
    closed: true,
    options: [
      { id: 'a', label: 'Hike', voterIds: ['f-maya', 'f-noah'] },
      { id: 'b', label: 'Museum', voterIds: [] },
    ],
  });
  const p3 = makePoll({
    id: 'p3',
    category: 'dates',
    closed: false,
    options: [
      { id: 'd1', label: 'Nov 14–18', voterIds: ['f-maya'] },
      { id: 'd2', label: 'Nov 20–24', voterIds: [] },
    ],
  });

  const all = [p1, p2, p3];
  const overview = computePollsSummary(all, 'f-noah');
  assert.equal(overview.total, 3);
  assert.equal(overview.openCount, 2);
  assert.equal(overview.closedCount, 1);
  assert.equal(overview.awaitingVoterCount, 2); // p1 & p3 open and Noah hasn't voted in either

  assert.equal(
    filterPolls(all, { category: 'dates', status: 'all' }).length,
    1,
  );
  assert.equal(
    filterPolls(all, {
      category: 'all',
      status: 'needs-vote',
      activeVoterId: 'f-noah',
    }).length,
    2,
  );
  assert.equal(hasFriendVotedInPoll(p1, 'f-maya'), true);
  assert.equal(hasFriendVotedInPoll(p1, 'f-noah'), false);

  const pruned = pruneDeletedFriendFromPolls(all, 'f-maya');
  assert.equal(pruned[0].createdById, undefined);
  assert.deepEqual(pruned[0].options[0].voterIds, []);

  const normalized = normalizePolls(
    [
      p1,
      { id: 'bad-single-opt', question: 'Only one?', category: 'dates', options: [{ id: 'x', label: 'X', voterIds: [] }] },
      { id: 'bad-cat', question: 'Bad', category: 'flights', options: [] },
    ],
    sampleFriends,
  );
  assert.equal(normalized.length, 1);
});
