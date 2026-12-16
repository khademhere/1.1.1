import type { Expense, ExpenseComment, Friend } from '../types/trip';

export const MAX_COMMENT_LENGTH = 500;

export function normalizeCommentBody(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').trim();
}

export type CommentValidationResult =
  | { ok: true; body: string; author: Friend }
  | { ok: false; error: string };

export function validateCommentInput(
  rawBody: string,
  authorId: string,
  friends: Friend[],
): CommentValidationResult {
  const author = friends.find((f) => f.id === authorId);
  if (!author) {
    return { ok: false, error: 'Select a trip member before posting a note.' };
  }

  const body = normalizeCommentBody(rawBody);
  if (!body) {
    return { ok: false, error: 'Write a note or comment before posting.' };
  }

  if (body.length > MAX_COMMENT_LENGTH) {
    return {
      ok: false,
      error: `Keep comments under ${MAX_COMMENT_LENGTH} characters.`,
    };
  }

  return { ok: true, body, author };
}

export function createExpenseComment(
  author: Friend,
  body: string,
  nowIso = new Date().toISOString(),
  id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
): ExpenseComment {
  return {
    id,
    authorId: author.id,
    authorName: author.name,
    body: normalizeCommentBody(body),
    createdAt: nowIso,
  };
}

export function addExpenseComment(
  expenses: Expense[],
  expenseId: string,
  author: Friend,
  rawBody: string,
  nowIso = new Date().toISOString(),
): Expense[] {
  const body = normalizeCommentBody(rawBody);
  if (!body) return expenses;

  const comment = createExpenseComment(author, body, nowIso);
  return expenses.map((exp) => {
    if (exp.id !== expenseId) return exp;
    const existing = exp.comments ?? [];
    return {
      ...exp,
      comments: [...existing, comment],
    };
  });
}

export function deleteExpenseComment(
  expenses: Expense[],
  expenseId: string,
  commentId: string,
): Expense[] {
  return expenses.map((exp) => {
    if (exp.id !== expenseId || !exp.comments?.length) return exp;
    const remaining = exp.comments.filter((c) => c.id !== commentId);
    if (remaining.length === exp.comments.length) return exp;
    return {
      ...exp,
      comments: remaining.length > 0 ? remaining : undefined,
    };
  });
}

export function getExpenseCommentCount(expense: Expense): number {
  return expense.comments?.length ?? 0;
}

export function resolveCommentAuthorName(
  comment: ExpenseComment,
  friends: Friend[],
): string {
  const current = friends.find((f) => f.id === comment.authorId);
  if (current) return current.name;
  return comment.authorName?.trim() || 'Trip Member';
}

export function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || 'TM').toUpperCase();
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatCommentTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  const month = MONTH_NAMES[parsed.getMonth()];
  const day = parsed.getDate();
  const hours24 = parsed.getHours();
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${month} ${day} · ${hours12}:${minutes} ${period}`;
}
