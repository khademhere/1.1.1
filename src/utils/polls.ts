import type { PollCategory, PollOption, TripPoll } from '../types/trip';

export const POLL_CATEGORY_LABELS: Record<PollCategory, string> = {
  activity: 'Activity',
  restaurant: 'Restaurant',
  dates: 'Dates',
};

export const POLL_CATEGORY_OPTIONS: {
  id: PollCategory;
  label: string;
  filterLabel: string;
  questionPlaceholder: string;
  optionPlaceholder: string;
}[] = [
  {
    id: 'activity',
    label: 'Activity',
    filterLabel: 'Activities',
    questionPlaceholder: 'e.g. Which morning excursion on Day 3?',
    optionPlaceholder: 'e.g. Fushimi Inari sunrise hike',
  },
  {
    id: 'restaurant',
    label: 'Restaurant',
    filterLabel: 'Restaurants',
    questionPlaceholder: 'e.g. Where should we book dinner in Gion?',
    optionPlaceholder: 'e.g. Pontocho Kappo Izakaya',
  },
  {
    id: 'dates',
    label: 'Dates',
    filterLabel: 'Dates',
    questionPlaceholder: 'e.g. Best weekend window for our Hakone stay?',
    optionPlaceholder: 'e.g. Nov 16 – Nov 18 (Mon–Wed)',
  },
];

export interface PollOptionResult {
  option: PollOption;
  votes: number;
  percentOfVoters: number;
  percentOfVotes: number;
  isLeading: boolean;
}

export interface PollResultSummary {
  totalVotes: number;
  uniqueVoterIds: string[];
  participationCount: number;
  memberCount: number;
  participationPercent: number;
  leadingCount: number;
  isTie: boolean;
  winningOptionIds: string[];
  options: PollOptionResult[];
}

export interface PollsOverviewSummary {
  total: number;
  openCount: number;
  closedCount: number;
  awaitingVoterCount: number;
  byCategory: Record<PollCategory, number>;
}

export interface PollFilterOptions {
  category: 'all' | PollCategory;
  status: 'all' | 'open' | 'closed' | 'needs-vote';
  activeVoterId?: string;
}

export function isValidPollCategory(value: unknown): value is PollCategory {
  return value === 'activity' || value === 'restaurant' || value === 'dates';
}

export function normalizePollLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizePolls(
  rawPolls: unknown,
  validFriendIds?: Set<string>,
): TripPoll[] {
  if (!Array.isArray(rawPolls)) return [];

  const result: TripPoll[] = [];
  const seenPollIds = new Set<string>();

  for (const item of rawPolls) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TripPoll>;
    if (typeof candidate.id !== 'string' || !candidate.id.trim()) continue;
    if (seenPollIds.has(candidate.id)) continue;

    const question =
      typeof candidate.question === 'string'
        ? normalizePollLabel(candidate.question)
        : '';
    if (!question) continue;
    if (!isValidPollCategory(candidate.category)) continue;
    if (!Array.isArray(candidate.options)) continue;

    const options: PollOption[] = [];
    const seenOptionIds = new Set<string>();

    for (const rawOpt of candidate.options) {
      if (!rawOpt || typeof rawOpt !== 'object') continue;
      const opt = rawOpt as Partial<PollOption>;
      if (typeof opt.id !== 'string' || !opt.id.trim()) continue;
      if (seenOptionIds.has(opt.id)) continue;
      const label =
        typeof opt.label === 'string' ? normalizePollLabel(opt.label) : '';
      if (!label) continue;

      const rawVoters = Array.isArray(opt.voterIds) ? opt.voterIds : [];
      const voterSet = new Set<string>();
      for (const voterId of rawVoters) {
        if (typeof voterId !== 'string' || !voterId.trim()) continue;
        if (validFriendIds && !validFriendIds.has(voterId)) continue;
        voterSet.add(voterId);
      }

      const detail =
        typeof opt.detail === 'string' && opt.detail.trim()
          ? normalizePollLabel(opt.detail)
          : undefined;

      seenOptionIds.add(opt.id);
      options.push({
        id: opt.id,
        label,
        detail,
        voterIds: Array.from(voterSet),
      });
    }

    if (options.length < 2) continue;

    const createdById =
      typeof candidate.createdById === 'string' &&
      (!validFriendIds || validFriendIds.has(candidate.createdById))
        ? candidate.createdById
        : undefined;

    seenPollIds.add(candidate.id);
    result.push({
      id: candidate.id,
      question,
      category: candidate.category,
      allowMultiple: Boolean(candidate.allowMultiple),
      closed: Boolean(candidate.closed),
      createdById,
      createdAt:
        typeof candidate.createdAt === 'string' && candidate.createdAt.trim()
          ? candidate.createdAt
          : new Date().toISOString(),
      options,
    });
  }

  return result;
}

export function togglePollVote(
  poll: TripPoll,
  optionId: string,
  voterId: string,
): TripPoll {
  if (poll.closed || !voterId.trim()) {
    return poll;
  }

  const targetExists = poll.options.some((opt) => opt.id === optionId);
  if (!targetExists) {
    return poll;
  }

  const alreadyVotedTarget = poll.options.some(
    (opt) => opt.id === optionId && opt.voterIds.includes(voterId),
  );

  if (poll.allowMultiple) {
    return {
      ...poll,
      options: poll.options.map((opt) => {
        if (opt.id !== optionId) return opt;
        if (alreadyVotedTarget) {
          return {
            ...opt,
            voterIds: opt.voterIds.filter((id) => id !== voterId),
          };
        }
        return {
          ...opt,
          voterIds: Array.from(new Set([...opt.voterIds, voterId])),
        };
      }),
    };
  }

  // Single-choice poll: clicking selected option removes vote; clicking another switches vote
  return {
    ...poll,
    options: poll.options.map((opt) => {
      const withoutVoter = opt.voterIds.filter((id) => id !== voterId);
      if (opt.id !== optionId) {
        return withoutVoter.length === opt.voterIds.length
          ? opt
          : { ...opt, voterIds: withoutVoter };
      }
      if (alreadyVotedTarget) {
        return { ...opt, voterIds: withoutVoter };
      }
      return { ...opt, voterIds: [...withoutVoter, voterId] };
    }),
  };
}

export function validateNewPollInput(
  question: string,
  rawOptions: { label: string; detail?: string }[],
): { ok: true; question: string; options: { label: string; detail?: string }[] } | { ok: false; error: string } {
  const cleanQuestion = normalizePollLabel(question);
  if (!cleanQuestion) {
    return { ok: false, error: 'Enter a poll question for the group.' };
  }

  const cleanedOptions: { label: string; detail?: string }[] = [];
  const seenLabels = new Set<string>();

  for (const item of rawOptions) {
    const label = normalizePollLabel(item.label);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seenLabels.has(key)) {
      return { ok: false, error: `Duplicate option "${label}". Make each choice distinct.` };
    }
    seenLabels.add(key);
    const detail = item.detail ? normalizePollLabel(item.detail) : undefined;
    cleanedOptions.push({
      label,
      detail: detail || undefined,
    });
  }

  if (cleanedOptions.length < 2) {
    return { ok: false, error: 'Provide at least 2 options to vote on.' };
  }

  return {
    ok: true,
    question: cleanQuestion,
    options: cleanedOptions,
  };
}

export function validateNewPollOption(
  poll: TripPoll,
  rawLabel: string,
): { ok: true; label: string } | { ok: false; error: string } {
  const label = normalizePollLabel(rawLabel);
  if (!label) {
    return { ok: false, error: 'Enter an option to add.' };
  }
  const duplicate = poll.options.some(
    (opt) => opt.label.toLowerCase() === label.toLowerCase(),
  );
  if (duplicate) {
    return { ok: false, error: `"${label}" is already an option in this poll.` };
  }
  return { ok: true, label };
}

export function addOptionToPoll(
  poll: TripPoll,
  optionId: string,
  rawLabel: string,
  rawDetail?: string,
): TripPoll {
  if (poll.closed) return poll;
  const validation = validateNewPollOption(poll, rawLabel);
  if (!validation.ok) return poll;

  const detail = rawDetail ? normalizePollLabel(rawDetail) : undefined;
  return {
    ...poll,
    options: [
      ...poll.options,
      {
        id: optionId,
        label: validation.label,
        detail: detail || undefined,
        voterIds: [],
      },
    ],
  };
}

export function removeOptionFromPoll(poll: TripPoll, optionId: string): TripPoll {
  if (poll.options.length <= 2) {
    return poll;
  }
  const filtered = poll.options.filter((opt) => opt.id !== optionId);
  if (filtered.length < 2) {
    return poll;
  }
  return {
    ...poll,
    options: filtered,
  };
}

export function computePollResults(
  poll: TripPoll,
  validFriendIds: Set<string>,
): PollResultSummary {
  const uniqueVoterSet = new Set<string>();
  let totalVotes = 0;

  const counts = poll.options.map((opt) => {
    const validVoters = opt.voterIds.filter((id) => validFriendIds.has(id));
    for (const voterId of validVoters) {
      uniqueVoterSet.add(voterId);
    }
    totalVotes += validVoters.length;
    return { option: opt, votes: validVoters.length };
  });

  const uniqueVoterIds = Array.from(uniqueVoterSet);
  const participationCount = uniqueVoterIds.length;
  const memberCount = validFriendIds.size;
  const participationPercent =
    memberCount > 0 ? Math.round((participationCount / memberCount) * 100) : 0;

  const leadingCount = counts.reduce((max, entry) => Math.max(max, entry.votes), 0);
  const winningOptionIds =
    leadingCount > 0
      ? counts.filter((entry) => entry.votes === leadingCount).map((entry) => entry.option.id)
      : [];
  const isTie = winningOptionIds.length > 1;

  const options: PollOptionResult[] = counts.map(({ option, votes }) => ({
    option,
    votes,
    percentOfVoters:
      participationCount > 0 ? Math.round((votes / participationCount) * 100) : 0,
    percentOfVotes: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0,
    isLeading: leadingCount > 0 && votes === leadingCount,
  }));

  return {
    totalVotes,
    uniqueVoterIds,
    participationCount,
    memberCount,
    participationPercent,
    leadingCount,
    isTie,
    winningOptionIds,
    options,
  };
}

export function hasFriendVotedInPoll(poll: TripPoll, friendId: string): boolean {
  if (!friendId) return false;
  return poll.options.some((opt) => opt.voterIds.includes(friendId));
}

export function computePollsSummary(
  polls: TripPoll[],
  activeVoterId?: string,
): PollsOverviewSummary {
  const byCategory: Record<PollCategory, number> = {
    activity: 0,
    restaurant: 0,
    dates: 0,
  };

  let openCount = 0;
  let closedCount = 0;
  let awaitingVoterCount = 0;

  for (const poll of polls) {
    byCategory[poll.category] += 1;
    if (poll.closed) {
      closedCount += 1;
    } else {
      openCount += 1;
      if (activeVoterId && !hasFriendVotedInPoll(poll, activeVoterId)) {
        awaitingVoterCount += 1;
      }
    }
  }

  return {
    total: polls.length,
    openCount,
    closedCount,
    awaitingVoterCount,
    byCategory,
  };
}

export function filterPolls(
  polls: TripPoll[],
  filter: PollFilterOptions,
): TripPoll[] {
  return polls.filter((poll) => {
    if (filter.category !== 'all' && poll.category !== filter.category) {
      return false;
    }
    if (filter.status === 'open' && poll.closed) {
      return false;
    }
    if (filter.status === 'closed' && !poll.closed) {
      return false;
    }
    if (
      filter.status === 'needs-vote' &&
      (poll.closed ||
        !filter.activeVoterId ||
        hasFriendVotedInPoll(poll, filter.activeVoterId))
    ) {
      return false;
    }
    return true;
  });
}

export function pruneDeletedFriendFromPolls(
  polls: TripPoll[],
  deletedFriendId: string,
): TripPoll[] {
  return polls.map((poll) => ({
    ...poll,
    createdById: poll.createdById === deletedFriendId ? undefined : poll.createdById,
    options: poll.options.map((opt) => ({
      ...opt,
      voterIds: opt.voterIds.filter((id) => id !== deletedFriendId),
    })),
  }));
}
