import { MessageSquare, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Expense, Friend } from '../types/trip';
import {
  MAX_COMMENT_LENGTH,
  formatCommentTimestamp,
  getAuthorInitials,
  resolveCommentAuthorName,
  validateCommentInput,
} from '../utils/comments';

interface ReceiptCommentsThreadProps {
  expense: Expense;
  friends: Friend[];
  myFriendId?: string | null;
  onAddComment: (expenseId: string, authorId: string, body: string) => void;
  onDeleteComment: (expenseId: string, commentId: string) => void;
  onClose: () => void;
}

export function ReceiptCommentsThread({
  expense,
  friends,
  myFriendId,
  onAddComment,
  onDeleteComment,
  onClose,
}: ReceiptCommentsThreadProps) {
  const defaultAuthorId =
    myFriendId && friends.some((f) => f.id === myFriendId)
      ? myFriendId
      : friends.some((f) => f.id === expense.paidById)
        ? expense.paidById
        : (friends[0]?.id ?? '');

  const [authorId, setAuthorId] = useState(defaultAuthorId);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (myFriendId && friends.some((f) => f.id === myFriendId)) {
      setAuthorId(myFriendId);
    }
  }, [myFriendId, friends]);

  useEffect(() => {
    if (!friends.some((f) => f.id === authorId)) {
      setAuthorId(defaultAuthorId);
    }
  }, [friends, authorId, defaultAuthorId]);

  const comments = expense.comments ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateCommentInput(body, authorId, friends);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    onAddComment(expense.id, result.author.id, result.body);
    setBody('');
    setError(null);
  };

  return (
    <div
      className="mt-3 border-t border-slate-100 pt-3 sm:pl-12"
      data-testid={`comment-thread-${expense.id}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <MessageSquare className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="font-semibold text-slate-700">Notes & Discussion</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {comments.length === 0
              ? 'No notes yet'
              : `${comments.length} ${comments.length === 1 ? 'note' : 'notes'}`}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Hide
        </button>
      </div>

      {comments.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">
          Share context about this split, attach booking notes, or leave a reminder for the group.
        </p>
      ) : (
        <ul
          className="mt-2.5 space-y-2.5"
          aria-label={`Comments on ${expense.description}`}
          data-testid={`comment-list-${expense.id}`}
        >
          {comments.map((comment) => {
            const authorName = resolveCommentAuthorName(comment, friends);
            const timestamp = formatCommentTimestamp(comment.createdAt);
            return (
              <li
                key={comment.id}
                className="flex items-start justify-between gap-2.5"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <div
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 font-display text-[10px] font-semibold text-slate-700"
                    aria-hidden="true"
                  >
                    {getAuthorInitials(authorName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                      <span className="font-semibold text-slate-900">
                        {authorName}
                        {comment.authorId === myFriendId ? ' (You)' : ''}
                      </span>
                      {timestamp && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500 tabular-nums">{timestamp}</span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                      {comment.body}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteComment(expense.id, comment.id)}
                  aria-label={`Delete note by ${authorName}`}
                  title="Delete note"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor={`comment-author-${expense.id}`}
              className="text-xs font-medium text-slate-600"
            >
              Posting as
            </label>
            <select
              id={`comment-author-${expense.id}`}
              value={authorId}
              onChange={(e) => {
                setAuthorId(e.target.value);
                if (error) setError(null);
              }}
              disabled={friends.length === 0}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
            >
              {friends.length === 0 ? (
                <option value="">No travelers</option>
              ) : (
                friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.id === myFriendId ? ' (You)' : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          {body.length >= 350 && (
            <span
              className={`text-xs tabular-nums ${
                body.trim().length > MAX_COMMENT_LENGTH
                  ? 'font-medium text-red-700'
                  : 'text-slate-500'
              }`}
            >
              {body.trim().length}/{MAX_COMMENT_LENGTH}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor={`comment-body-${expense.id}`} className="sr-only">
              Add a note or comment on {expense.description}
            </label>
            <textarea
              id={`comment-body-${expense.id}`}
              rows={2}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError(null);
              }}
              disabled={friends.length === 0}
              placeholder="Add a note, booking detail, or question about this split..."
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-50"
            />
          </div>

          <button
            type="submit"
            disabled={friends.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Post Note</span>
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
