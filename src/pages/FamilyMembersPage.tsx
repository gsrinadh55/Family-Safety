import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Mail,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { Avatar } from '../components/Avatar';
import {
  acceptFamilyInvitation,
  cancelFamilyInvitation,
  rejectFamilyInvitation,
  removeFamilyConnection,
  sendFamilyInvitation,
  updateSharingGrantPermissions,
} from '../lib/safetyService';
import { FamilyInvitation, SharingGrant, UserRole } from '../types/safety';
import { formatRelativeTime } from '../lib/formatters';

export const FamilyMembersPage: React.FC = () => {
  const { profile } = useAuth();
  const {
    sentInvitations,
    receivedInvitations,
    outgoingGrants,
    incomingGrants,
    pushToast,
  } = useSafetyData();

  const [inviteEmail, setInviteEmail] = useState('');
  const [relationship, setRelationship] = useState('Parent');
  const [requestedRole, setRequestedRole] = useState<UserRole>('member');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const pendingIncoming = receivedInvitations.filter((i) => i.status === 'pending');
  const pendingSent = sentInvitations.filter((i) => i.status === 'pending');

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setSuccess(null);

    const normalized = inviteEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    const alreadyConnected = outgoingGrants.some(
      (g) => g.viewerEmail.toLowerCase() === normalized
    );
    if (alreadyConnected) {
      setError('This family member is already connected to your circle.');
      return;
    }

    setSending(true);
    try {
      await sendFamilyInvitation({
        fromProfile: profile,
        toEmail: normalized,
        relationship: relationship.trim() || 'Family Member',
        requestedRole,
      });
      setInviteEmail('');
      setSuccess(
        `Invitation sent to ${normalized}. They will see it immediately upon signing into Family Safety with that email.`
      );
      pushToast({
        tone: 'success',
        title: 'Family invitation sent',
        body: `Invited ${normalized} (${relationship}).`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invitation.');
    } finally {
      setSending(false);
    }
  };

  const handleAccept = async (inv: FamilyInvitation) => {
    if (!profile) return;
    setBusyId(inv.id);
    setError(null);
    try {
      await acceptFamilyInvitation(inv, profile);
      pushToast({
        tone: 'success',
        title: 'Invitation accepted',
        body: `Connected with ${inv.fromName}. Choose below whether they can view your location.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (inv: FamilyInvitation) => {
    if (!profile) return;
    setBusyId(inv.id);
    try {
      await rejectFamilyInvitation(inv.id, profile);
      pushToast({ tone: 'info', title: 'Invitation declined', body: `Declined request from ${inv.fromName}.` });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to decline invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (inv: FamilyInvitation) => {
    setBusyId(inv.id);
    try {
      await cancelFamilyInvitation(inv.id);
      pushToast({ tone: 'info', title: 'Invitation cancelled', body: `Cancelled invite to ${inv.toEmail}.` });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePermission = async (
    grant: SharingGrant,
    field: 'canViewLocation' | 'canReceiveSos'
  ) => {
    setBusyId(`${grant.id}:${field}`);
    setError(null);
    try {
      const nextVal = !grant[field];
      await updateSharingGrantPermissions(
        grant,
        { [field]: nextVal },
        outgoingGrants
      );
      pushToast({
        tone: 'success',
        title: 'Permission updated',
        body:
          field === 'canViewLocation'
            ? nextVal
              ? `${grant.viewerName} is now authorized to view your shared location.`
              : `Revoked ${grant.viewerName}'s access to your location.`
            : nextVal
              ? `${grant.viewerName} will receive your emergency SOS alerts.`
              : `${grant.viewerName} removed from your SOS recipients.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveContact = async (grant: SharingGrant) => {
    if (!profile) return;
    setBusyId(`remove:${grant.id}`);
    setError(null);
    try {
      await removeFamilyConnection(profile.uid, grant.viewerUid, outgoingGrants);
      pushToast({
        tone: 'info',
        title: 'Family contact removed',
        body: `Disconnected from ${grant.viewerName} and revoked location access.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove contact.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Send Family Invitation Form */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-3 mb-5">
          <UserPlus className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Invite a Trusted Family Member
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Enter the email address your family member uses for Family Safety. Accepting an
              invitation connects your accounts, while location sharing always remains OFF until
              explicitly enabled.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 text-sm flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSendInvite} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label htmlFor="invite-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Family member email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              maxLength={120}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="parent@example.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="invite-rel" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Relationship label
            </label>
            <input
              id="invite-rel"
              type="text"
              required
              maxLength={50}
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="Mother, Father, Son..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="invite-role" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Role
            </label>
            <select
              id="invite-role"
              value={requestedRole}
              onChange={(e) => setRequestedRole(e.target.value as UserRole)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="member">Member</option>
              <option value="admin">Monitor</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#0F2140] text-white hover:bg-[#16305B] dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </section>

      {/* Pending Incoming Invitations */}
      {pendingIncoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Incoming Invitations ({pendingIncoming.length})
          </h2>
          <div className="space-y-3">
            {pendingIncoming.map((inv) => (
              <div
                key={inv.id}
                className="bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar name={inv.fromName} photoUrl={inv.fromPhotoUrl} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {inv.fromName} invited you to connect
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {inv.fromEmail} · Relationship: {inv.relationship} ·{' '}
                      {formatRelativeTime(inv.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={() => handleAccept(inv)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept Invitation
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={() => handleReject(inv)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Connected Trusted Contacts & Per-Contact Consent */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Trusted Family Contacts & Permissions ({outgoingGrants.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Control individually who can see your shared location and who receives your emergency SOS
            alerts.
          </p>
        </div>

        {outgoingGrants.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No connected contacts yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Send an invitation above or accept a pending request from a family member to manage
              your sharing permissions here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {outgoingGrants.map((grant) => {
              const incomingCounterpart = incomingGrants.find(
                (ig) => ig.sharerUid === grant.viewerUid
              );
              return (
                <div
                  key={grant.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar name={grant.viewerName} photoUrl={grant.viewerPhotoUrl} size="lg" />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {grant.viewerName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {grant.relationship} · {grant.viewerEmail}
                        {grant.viewerPhone ? ` · ${grant.viewerPhone}` : ''}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                        Their sharing with you:{' '}
                        <strong
                          className={
                            incomingCounterpart?.canViewLocation
                              ? 'text-teal-700 dark:text-teal-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {incomingCounterpart?.canViewLocation
                            ? 'Authorized to view their location'
                            : 'Not sharing location with you'}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === `${grant.id}:canViewLocation`}
                      onClick={() => handleTogglePermission(grant, 'canViewLocation')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        grant.canViewLocation
                          ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {grant.canViewLocation
                        ? 'Location Access: ALLOWED'
                        : 'Location Access: OFF'}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === `${grant.id}:canReceiveSos`}
                      onClick={() => handleTogglePermission(grant, 'canReceiveSos')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                        grant.canReceiveSos
                          ? 'bg-[#0F2140] text-white border-[#0F2140] dark:bg-slate-200 dark:text-slate-900'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {grant.canReceiveSos ? 'SOS Alerts: ON' : 'SOS Alerts: OFF'}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === `remove:${grant.id}`}
                      onClick={() => handleRemoveContact(grant)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                      title="Remove family connection"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sent Pending Invitations */}
      {pendingSent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400" />
            Pending Sent Invitations ({pendingSent.length})
          </h2>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
            {pendingSent.map((inv) => (
              <div
                key={inv.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {inv.toEmail}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {inv.relationship} · Sent {formatRelativeTime(inv.createdAt)} · Waiting for
                      acceptance
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === inv.id}
                  onClick={() => handleCancel(inv)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel Invite
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
