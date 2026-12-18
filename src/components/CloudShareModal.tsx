import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  Copy,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CloudTripSummary } from '../services/cloudTrips';
import type { TripLibraryEntry } from '../types/trip';
import { buildInviteShareUrl } from '../utils/cloudInvite';
import { formatTripDateRange } from '../utils/recurring';

interface CloudShareModalProps {
  isOpen: boolean;
  user: User | null;
  authReady: boolean;
  activeEntry: TripLibraryEntry;
  cloudTrips: CloudTripSummary[];
  pendingInviteRaw: string | null;
  myFriendId?: string | null;
  onClaimFriend?: (friendId: string) => { ok: boolean; error?: string };
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onPublishActiveTrip: () => Promise<void>;
  onRotateInvite: (entry: TripLibraryEntry) => Promise<void>;
  onJoinByInvite: (rawInput: string) => Promise<void>;
  onOpenCloudTrip: (cloudTripId: string) => void;
  onLeaveOrDeleteCloudTrip: (entry: TripLibraryEntry) => Promise<void>;
  onDismissPendingInvite: () => void;
}

export function CloudShareModal({
  isOpen,
  user,
  authReady,
  activeEntry,
  cloudTrips,
  pendingInviteRaw,
  myFriendId,
  onClaimFriend,
  onClose,
  onSignIn,
  onSignOut,
  onPublishActiveTrip,
  onRotateInvite,
  onJoinByInvite,
  onOpenCloudTrip,
  onLeaveOrDeleteCloudTrip,
  onDismissPendingInvite,
}: CloudShareModalProps) {
  const [inviteInput, setInviteInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage(null);
    if (pendingInviteRaw) {
      setInviteInput(pendingInviteRaw);
    }
  }, [isOpen, pendingInviteRaw]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isCloudTrip = activeEntry.syncMode === 'cloud' && Boolean(activeEntry.cloudTripId);
  const isOwner = Boolean(user && activeEntry.ownerUid === user.uid);
  const shareUrl =
    isCloudTrip && activeEntry.cloudTripId && activeEntry.inviteCode
      ? buildInviteShareUrl(
          window.location.origin,
          window.location.pathname,
          activeEntry.cloudTripId,
          activeEntry.inviteCode,
        )
      : '';

  const copyText = async (value: string, key: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Clipboard access was blocked. Copy the code manually above.',
      });
    }
  };

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg?: string,
  ) => {
    setBusyAction(key);
    setStatusMessage(null);
    try {
      await fn();
      if (successMsg) {
        setStatusMessage({ kind: 'success', text: successMsg });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Cloud sync action failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cloud-share-title"
        data-testid="cloud-share-modal"
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-700">
              <Cloud className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cloud-share-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Cloud Sync &amp; Invite Links
              </h2>
              <p className="text-xs text-slate-500">
                Collaborate in real time across devices with shared trip links.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cloud sync modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {pendingInviteRaw && (
            <div
              data-testid="pending-invite-banner"
              className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium leading-relaxed">
                  You opened a shared trip invite link.{' '}
                  {user
                    ? 'Confirm below to sync and open the shared trip.'
                    : 'Sign in with Google to join and sync this trip in real time.'}
                </p>
                <button
                  type="button"
                  onClick={onDismissPendingInvite}
                  aria-label="Dismiss invite prompt"
                  className="text-blue-700 hover:text-blue-900 shrink-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {user && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'join-pending',
                      () => onJoinByInvite(pendingInviteRaw),
                      'Joined shared trip!',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Join Invited Trip</span>
                </button>
              )}
            </div>
          )}

          {statusMessage && (
            <div
              role={statusMessage.kind === 'error' ? 'alert' : 'status'}
              data-testid="cloud-sync-status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                statusMessage.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* Account Status */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            {!authReady ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                <span>Checking sign-in status...</span>
              </div>
            ) : user ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">Signed in with Google</p>
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {user.displayName || 'Traveler'} ·{' '}
                    <span className="font-normal text-slate-600">{user.email}</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('signout', onSignOut, 'Signed out.')}
                  data-testid="cloud-sign-out-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Sign in to enable real-time cloud sync
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Local trips stay saved on this browser. Sign in with Google to sync across devices and share invite links.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('signin', onSignIn)}
                  data-testid="cloud-google-signin-button"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {busyAction === 'signin' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}
          </div>

          {/* Active Trip Sync / Share Section */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Active Trip</p>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {activeEntry.trip.tripName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isCloudTrip
                    ? `Real-time cloud sync active · ${activeEntry.memberUids?.length ?? 1} connected ${
                        (activeEntry.memberUids?.length ?? 1) === 1 ? 'account' : 'accounts'
                      }`
                    : 'Local browser storage only — not yet shared to cloud.'}
                </p>
              </div>

              {!isCloudTrip && (
                <button
                  type="button"
                  disabled={!user || busyAction !== null}
                  onClick={() =>
                    void runAction(
                      'publish',
                      onPublishActiveTrip,
                      `Synced "${activeEntry.trip.tripName}" to the cloud.`,
                    )
                  }
                  data-testid="sync-trip-to-cloud-button"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {busyAction === 'publish' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Sync Trip to Cloud</span>
                </button>
              )}
            </div>

            {isCloudTrip && activeEntry.inviteCode && (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div>
                  <label
                    htmlFor="share-invite-url"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Shareable Invite Link
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="share-invite-url"
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void copyText(shareUrl, 'link')}
                      data-testid="copy-invite-link-button"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {copiedKey === 'link' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Invite code:</span>
                    <span
                      data-testid="active-invite-code"
                      className="font-mono font-semibold text-slate-900"
                    >
                      {activeEntry.inviteCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(activeEntry.inviteCode!, 'code')}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      {copiedKey === 'code' ? 'Copied!' : 'Copy code'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isOwner && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void runAction(
                            'rotate',
                            () => onRotateInvite(activeEntry),
                            'Generated a new invite link. Previous code disabled.',
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3 w-3 text-slate-500" aria-hidden="true" />
                        <span>Rotate Link</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(
                          'leave',
                          () => onLeaveOrDeleteCloudTrip(activeEntry),
                          isOwner
                            ? 'Deleted cloud trip copy.'
                            : 'Left shared cloud trip.',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:border-red-200 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{isOwner ? 'Remove from Cloud' : 'Leave Trip'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            {onClaimFriend && activeEntry.trip.friends.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <label
                  htmlFor="cloud-modal-claim-profile"
                  className="text-xs font-medium text-slate-700"
                >
                  Your traveler profile on this trip
                </label>
                <select
                  id="cloud-modal-claim-profile"
                  data-testid="cloud-modal-claim-profile"
                  value={myFriendId ?? ''}
                  onChange={(e) => {
                    const result = onClaimFriend(e.target.value);
                    if (!result.ok && result.error) {
                      setStatusMessage({ kind: 'error', text: result.error });
                    } else if (e.target.value) {
                      const claimedName =
                        activeEntry.trip.friends.find((f) => f.id === e.target.value)
                          ?.name ?? 'Traveler';
                      setStatusMessage({
                        kind: 'success',
                        text: `Claimed profile as ${claimedName}.`,
                      });
                    }
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">Not claimed</option>
                  {activeEntry.trip.friends.map((friend) => {
                    const ownerUid = Object.entries(
                      activeEntry.trip.memberProfiles ?? {},
                    ).find(([, claimedId]) => claimedId === friend.id)?.[0];
                    const claimedByOther = Boolean(
                      ownerUid && (!user || ownerUid !== user.uid),
                    );
                    return (
                      <option
                        key={friend.id}
                        value={friend.id}
                        disabled={claimedByOther}
                      >
                        {friend.name}
                        {friend.id === myFriendId
                          ? ' (You)'
                          : claimedByOther
                            ? ' (Claimed)'
                            : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>

          {/* Join a Shared Trip */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                'join',
                () => onJoinByInvite(inviteInput),
                'Joined shared trip!',
              );
            }}
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
          >
            <label
              htmlFor="join-invite-input"
              className="block text-xs font-semibold text-slate-800"
            >
              Join a Shared Trip
            </label>
            <div className="flex items-center gap-2">
              <input
                id="join-invite-input"
                data-testid="join-invite-input"
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste invite link or code (e.g. WAY-7K9P2M)"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                disabled={!user || !inviteInput.trim() || busyAction !== null}
                data-testid="join-invite-submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Join Trip</span>
              </button>
            </div>
            {!user && (
              <p className="text-[11px] text-slate-500">
                Sign in with Google above to join someone else’s shared trip link.
              </p>
            )}
          </form>

          {/* Connected Cloud Trips */}
          {user && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Your Cloud Trips ({cloudTrips.length})
                </span>
                <span className="text-slate-500">Live updates enabled</span>
              </div>

              {cloudTrips.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-4 text-center text-xs text-slate-500">
                  No cloud-synced trips yet. Sync your active trip above or join with an invite link.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {cloudTrips.map((ct) => {
                    const isCurrent = activeEntry.cloudTripId === ct.cloudTripId;
                    return (
                      <li
                        key={ct.cloudTripId}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {ct.tripName}
                          </p>
                          <p className="mt-0.5 text-slate-500 tabular-nums">
                            {formatTripDateRange(ct.startDate, ct.endDate)} ·{' '}
                            {ct.memberUids.length}{' '}
                            {ct.memberUids.length === 1 ? 'member' : 'members'} · Code{' '}
                            <span className="font-mono">{ct.inviteCode}</span>
                          </p>
                        </div>

                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-700 shrink-0">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Open</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenCloudTrip(ct.cloudTripId);
                              onClose();
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                          >
                            Switch
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
