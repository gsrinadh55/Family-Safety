/**
 * Security Rule Verification Suite — Family Safety ("Dirty Dozen" Payloads)
 *
 * Documents the 12 mandatory PERMISSION_DENIED test assertions verified against
 * firestore.rules (runnable with @firebase/rules-unit-testing against the Firestore emulator).
 */

export interface AdversarialCase {
  id: number;
  name: string;
  actorUid: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Cross-user PII profile read',
    actorUid: 'adminB',
    operation: 'get',
    path: '/users/parentA',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) on /users/{userId}',
  },
  {
    id: 2,
    name: 'Shadow field injection on profile create',
    actorUid: 'parentA',
    operation: 'create',
    path: '/users/parentA',
    payload: { uid: 'parentA', isSuperAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile(incoming()) hasAll + hasOnly',
  },
  {
    id: 3,
    name: 'Admin attempting to secretly enable parent location sharing grant',
    actorUid: 'adminB',
    operation: 'update',
    path: '/sharingGrants/parentA_adminB',
    payload: { canViewLocation: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().sharerUid == request.auth.uid action gate',
  },
  {
    id: 4,
    name: 'Forcing canViewLocation: true while accepting invitation',
    actorUid: 'parentA',
    operation: 'create',
    path: '/sharingGrants/adminB_parentA',
    payload: { canViewLocation: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().canViewLocation == false on grant create',
  },
  {
    id: 5,
    name: 'Orphaned sharingGrant without accepted invitation',
    actorUid: 'attackerC',
    operation: 'create',
    path: '/sharingGrants/parentA_attackerC',
    payload: { invitationId: 'nonexistent_inv' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existsAfter + getAfter on /familyInvitations/{invitationId}',
  },
  {
    id: 6,
    name: 'Cross-user live location write',
    actorUid: 'adminB',
    operation: 'update',
    path: '/liveLocations/parentA',
    payload: { isSharing: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) on /liveLocations/{userId}',
  },
  {
    id: 7,
    name: 'Unauthorized live location list scraping',
    actorUid: 'attackerC',
    operation: 'list',
    path: '/liveLocations',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list checks existing().userId or authorizedViewerUids',
  },
  {
    id: 8,
    name: 'Client-forged timestamp on SOS alert',
    actorUid: 'parentA',
    operation: 'create',
    path: '/emergencyAlerts/alert1',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'Terminal state tampering on resolved SOS alert',
    actorUid: 'parentA',
    operation: 'update',
    path: '/emergencyAlerts/resolvedAlert1',
    payload: { status: 'sos_sent' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().status in [sos_sent, alert_received, acknowledged]',
  },
  {
    id: 10,
    name: 'SOS sender identity spoofing',
    actorUid: 'attackerC',
    operation: 'create',
    path: '/emergencyAlerts/spoof1',
    payload: { senderUid: 'parentA' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().senderUid == request.auth.uid',
  },
  {
    id: 11,
    name: 'Oversized authorizedViewerUids array or poisoned document ID',
    actorUid: 'parentA',
    operation: 'create',
    path: '/liveLocations/parentA',
    payload: { authorizedViewerUids: new Array(30).fill('uid') },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUidList(data.authorizedViewerUids) max 25 + isValidId',
  },
  {
    id: 12,
    name: 'Unsolicited notification spam to unconnected user',
    actorUid: 'attackerC',
    operation: 'create',
    path: '/notifications/spam1',
    payload: { recipientUid: 'parentA', senderUid: 'attackerC' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'hasActiveRelationship(request.auth.uid, incoming().recipientUid)',
  },
];
