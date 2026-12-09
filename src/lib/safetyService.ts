import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AlertStatus,
  EmergencyAlert,
  EmergencyMessageType,
  FamilyInvitation,
  LocationSource,
  NotificationType,
  SCHEMA_LIMITS,
  SharingGrant,
  UserProfile,
  UserRole,
} from '../types/safety';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampCoord(lat: number, lng: number, acc: number) {
  return {
    latitude: Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : 0,
    longitude: Number.isFinite(lng) ? Math.max(-180, Math.min(180, lng)) : 0,
    accuracy: Number.isFinite(acc) ? Math.max(0, Math.min(100000, Math.round(acc))) : 0,
  };
}

export function formatCoordsLabel(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export async function createUserProfile(params: {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  photoUrl?: string;
  accessibilityMode?: boolean;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    await setDoc(doc(db, 'users', params.uid), {
      uid: params.uid,
      fullName: clampString(params.fullName || 'Family Member', SCHEMA_LIMITS.NAME_MAX),
      email: clampString(params.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(params.phone || '', SCHEMA_LIMITS.PHONE_MAX),
      role: params.role,
      photoUrl: clampString(params.photoUrl || '', SCHEMA_LIMITS.PHOTO_URL_MAX),
      accessibilityMode: Boolean(params.accessibilityMode),
      isSharingLocation: false,
      retentionDays: 14,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'fullName' | 'phone' | 'role' | 'photoUrl' | 'accessibilityMode' | 'isSharingLocation' | 'retentionDays'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) {
    clean.fullName = clampString(updates.fullName || 'Family Member', SCHEMA_LIMITS.NAME_MAX);
  }
  if (updates.phone !== undefined) {
    clean.phone = clampString(updates.phone, SCHEMA_LIMITS.PHONE_MAX);
  }
  if (updates.role !== undefined) {
    clean.role = updates.role;
  }
  if (updates.photoUrl !== undefined) {
    clean.photoUrl = clampString(updates.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX);
  }
  if (updates.accessibilityMode !== undefined) {
    clean.accessibilityMode = Boolean(updates.accessibilityMode);
  }
  if (updates.isSharingLocation !== undefined) {
    clean.isSharingLocation = Boolean(updates.isSharingLocation);
  }
  if (updates.retentionDays !== undefined) {
    clean.retentionDays = updates.retentionDays;
  }
  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendFamilyInvitation(params: {
  fromProfile: UserProfile;
  toEmail: string;
  relationship: string;
  requestedRole: UserRole;
}): Promise<string> {
  const normalizedTarget = clampString(params.toEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
  if (!normalizedTarget || !normalizedTarget.includes('@')) {
    throw new Error('Please enter a valid family member email address.');
  }
  if (normalizedTarget === params.fromProfile.email.toLowerCase()) {
    throw new Error('You cannot send a family invitation to your own email address.');
  }

  const path = 'familyInvitations';
  try {
    const docRef = await addDoc(collection(db, path), {
      fromUid: params.fromProfile.uid,
      fromName: clampString(params.fromProfile.fullName, SCHEMA_LIMITS.NAME_MAX),
      fromEmail: clampString(params.fromProfile.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      fromPhone: clampString(params.fromProfile.phone, SCHEMA_LIMITS.PHONE_MAX),
      fromPhotoUrl: clampString(params.fromProfile.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
      toEmail: normalizedTarget,
      toUid: '',
      toName: '',
      relationship: clampString(params.relationship || 'Family Member', SCHEMA_LIMITS.RELATIONSHIP_MAX),
      requestedRole: params.requestedRole,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFamilyInvitation(
  invitation: FamilyInvitation,
  acceptor: UserProfile
): Promise<void> {
  const invPath = `familyInvitations/${invitation.id}`;
  const grantFromToId = `${invitation.fromUid}_${acceptor.uid}`;
  const grantToFromId = `${acceptor.uid}_${invitation.fromUid}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'familyInvitations', invitation.id), {
      status: 'accepted',
      toUid: acceptor.uid,
      toName: clampString(acceptor.fullName, SCHEMA_LIMITS.NAME_MAX),
      updatedAt: serverTimestamp(),
    });

    // Consent invariant: canViewLocation ALWAYS starts false until each user explicitly opts in
    batch.set(doc(db, 'sharingGrants', grantFromToId), {
      invitationId: invitation.id,
      sharerUid: invitation.fromUid,
      viewerUid: acceptor.uid,
      sharerName: clampString(invitation.fromName, SCHEMA_LIMITS.NAME_MAX),
      viewerName: clampString(acceptor.fullName, SCHEMA_LIMITS.NAME_MAX),
      sharerEmail: clampString(invitation.fromEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      viewerEmail: clampString(acceptor.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      sharerPhone: clampString(invitation.fromPhone, SCHEMA_LIMITS.PHONE_MAX),
      viewerPhone: clampString(acceptor.phone, SCHEMA_LIMITS.PHONE_MAX),
      sharerPhotoUrl: clampString(invitation.fromPhotoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
      viewerPhotoUrl: clampString(acceptor.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
      relationship: clampString(invitation.relationship, SCHEMA_LIMITS.RELATIONSHIP_MAX),
      canViewLocation: false,
      canReceiveSos: true,
      sharerSharingActive: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'sharingGrants', grantToFromId), {
      invitationId: invitation.id,
      sharerUid: acceptor.uid,
      viewerUid: invitation.fromUid,
      sharerName: clampString(acceptor.fullName, SCHEMA_LIMITS.NAME_MAX),
      viewerName: clampString(invitation.fromName, SCHEMA_LIMITS.NAME_MAX),
      sharerEmail: clampString(acceptor.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      viewerEmail: clampString(invitation.fromEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      sharerPhone: clampString(acceptor.phone, SCHEMA_LIMITS.PHONE_MAX),
      viewerPhone: clampString(invitation.fromPhone, SCHEMA_LIMITS.PHONE_MAX),
      sharerPhotoUrl: clampString(acceptor.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
      viewerPhotoUrl: clampString(invitation.fromPhotoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
      relationship: clampString(invitation.relationship, SCHEMA_LIMITS.RELATIONSHIP_MAX),
      canViewLocation: false,
      canReceiveSos: true,
      sharerSharingActive: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Notify inviter after relationship exists
    await createSafetyNotification({
      recipientUid: invitation.fromUid,
      senderUid: acceptor.uid,
      senderName: acceptor.fullName,
      type: 'invitation_accepted',
      title: 'Family invitation accepted',
      body: `${acceptor.fullName} joined your trusted family circle. Location sharing remains off until they choose to enable it.`,
      relatedId: invitation.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function rejectFamilyInvitation(
  invitationId: string,
  rejector: UserProfile
): Promise<void> {
  const path = `familyInvitations/${invitationId}`;
  try {
    await updateDoc(doc(db, 'familyInvitations', invitationId), {
      status: 'rejected',
      toUid: rejector.uid,
      toName: clampString(rejector.fullName, SCHEMA_LIMITS.NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelFamilyInvitation(invitationId: string): Promise<void> {
  const path = `familyInvitations/${invitationId}`;
  try {
    await updateDoc(doc(db, 'familyInvitations', invitationId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSharingGrantPermissions(
  grant: SharingGrant,
  updates: { canViewLocation?: boolean; canReceiveSos?: boolean },
  allOutgoingGrants: SharingGrant[]
): Promise<void> {
  const grantPath = `sharingGrants/${grant.id}`;
  try {
    await updateDoc(doc(db, 'sharingGrants', grant.id), {
      ...(updates.canViewLocation !== undefined ? { canViewLocation: updates.canViewLocation } : {}),
      ...(updates.canReceiveSos !== undefined ? { canReceiveSos: updates.canReceiveSos } : {}),
      updatedAt: serverTimestamp(),
    });

    if (updates.canViewLocation !== undefined) {
      const updatedViewerUids = allOutgoingGrants
        .map((g) => (g.id === grant.id ? { ...g, canViewLocation: updates.canViewLocation! } : g))
        .filter((g) => g.canViewLocation)
        .map((g) => g.viewerUid)
        .slice(0, SCHEMA_LIMITS.MAX_VIEWERS);

      const liveLocRef = doc(db, 'liveLocations', grant.sharerUid);
      const existingSnap = await getDoc(liveLocRef);
      if (existingSnap.exists()) {
        await updateDoc(liveLocRef, {
          authorizedViewerUids: updatedViewerUids,
          updatedAt: serverTimestamp(),
        });
      }

      // Sync recent history entries so revoked contacts immediately lose access
      const histQuery = query(
        collection(db, 'locationHistory'),
        where('userId', '==', grant.sharerUid)
      );
      const histSnap = await getDocs(histQuery);
      if (!histSnap.empty) {
        const batch = writeBatch(db);
        histSnap.docs.slice(0, 100).forEach((d) => {
          batch.update(d.ref, {
            authorizedViewerUids: updatedViewerUids,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, grantPath);
  }
}

export async function removeFamilyConnection(
  myUid: string,
  otherUid: string,
  remainingOutgoingGrants: SharingGrant[]
): Promise<void> {
  const myGrantId = `${myUid}_${otherUid}`;
  const otherGrantId = `${otherUid}_${myUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'sharingGrants', myGrantId));
    batch.delete(doc(db, 'sharingGrants', otherGrantId));
    await batch.commit();

    const updatedViewerUids = remainingOutgoingGrants
      .filter((g) => g.viewerUid !== otherUid && g.canViewLocation)
      .map((g) => g.viewerUid)
      .slice(0, SCHEMA_LIMITS.MAX_VIEWERS);

    const liveLocRef = doc(db, 'liveLocations', myUid);
    const liveSnap = await getDoc(liveLocRef);
    if (liveSnap.exists()) {
      await updateDoc(liveLocRef, {
        authorizedViewerUids: updatedViewerUids,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sharingGrants/${myGrantId}`);
  }
}

export async function publishLiveLocation(params: {
  profile: UserProfile;
  isSharing: boolean;
  hasCoordinates: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  addressLabel?: string;
  authorizedViewerUids: string[];
  recordHistory?: boolean;
  source?: LocationSource;
}): Promise<void> {
  const path = `liveLocations/${params.profile.uid}`;
  const coords = clampCoord(params.latitude, params.longitude, params.accuracy);
  const viewerUids = Array.from(new Set(params.authorizedViewerUids)).slice(
    0,
    SCHEMA_LIMITS.MAX_VIEWERS
  );
  const label = clampString(
    params.addressLabel ||
      (params.hasCoordinates ? formatCoordsLabel(coords.latitude, coords.longitude) : 'Location unavailable'),
    SCHEMA_LIMITS.ADDRESS_MAX
  );

  try {
    const liveRef = doc(db, 'liveLocations', params.profile.uid);
    const existing = await getDoc(liveRef);
    if (existing.exists()) {
      await updateDoc(liveRef, {
        userName: clampString(params.profile.fullName, SCHEMA_LIMITS.NAME_MAX),
        photoUrl: clampString(params.profile.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
        isSharing: params.isSharing,
        hasCoordinates: params.hasCoordinates,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        addressLabel: label,
        authorizedViewerUids: viewerUids,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(liveRef, {
        userId: params.profile.uid,
        userName: clampString(params.profile.fullName, SCHEMA_LIMITS.NAME_MAX),
        photoUrl: clampString(params.profile.photoUrl, SCHEMA_LIMITS.PHOTO_URL_MAX),
        isSharing: params.isSharing,
        hasCoordinates: params.hasCoordinates,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        addressLabel: label,
        authorizedViewerUids: viewerUids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.recordHistory && params.hasCoordinates) {
      await addDoc(collection(db, 'locationHistory'), {
        userId: params.profile.uid,
        userName: clampString(params.profile.fullName, SCHEMA_LIMITS.NAME_MAX),
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        addressLabel: label,
        source: params.source || 'live_update',
        authorizedViewerUids: viewerUids,
        recordedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncGrantsSharingState(
  outgoingGrants: SharingGrant[],
  isSharing: boolean,
  senderProfile: UserProfile
): Promise<void> {
  if (outgoingGrants.length === 0) return;
  try {
    const batch = writeBatch(db);
    outgoingGrants.forEach((grant) => {
      batch.update(doc(db, 'sharingGrants', grant.id), {
        sharerSharingActive: isSharing,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();

    const authorizedForLocation = outgoingGrants.filter((g) => g.canViewLocation);
    await Promise.all(
      authorizedForLocation.map((grant) =>
        createSafetyNotification({
          recipientUid: grant.viewerUid,
          senderUid: senderProfile.uid,
          senderName: senderProfile.fullName,
          type: isSharing ? 'sharing_enabled' : 'sharing_disabled',
          title: isSharing
            ? `${senderProfile.fullName} started sharing live location`
            : `${senderProfile.fullName} stopped sharing live location`,
          body: isSharing
            ? `${senderProfile.fullName} explicitly enabled live location sharing with you.`
            : `${senderProfile.fullName} turned off live location sharing. Only their last known location (if retained) will appear.`,
          relatedId: senderProfile.uid,
        })
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'sharingGrants');
  }
}

export async function clearMySavedLocation(uid: string): Promise<void> {
  const path = `liveLocations/${uid}`;
  try {
    await deleteDoc(doc(db, 'liveLocations', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteLocationHistoryEntry(entryId: string): Promise<void> {
  const path = `locationHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'locationHistory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllMyLocationHistory(uid: string): Promise<number> {
  const path = 'locationHistory';
  try {
    const q = query(collection(db, path), where('userId', '==', uid));
    const snap = await getDocs(q);
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createEmergencySosAlert(params: {
  sender: UserProfile;
  messageType: EmergencyMessageType;
  messageText: string;
  hasLocation: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  recipientUids: string[];
}): Promise<string> {
  const path = 'emergencyAlerts';
  const coords = params.hasLocation
    ? clampCoord(params.latitude, params.longitude, params.accuracy)
    : { latitude: 0, longitude: 0, accuracy: 0 };
  const recipients = Array.from(new Set(params.recipientUids)).slice(0, SCHEMA_LIMITS.MAX_VIEWERS);

  try {
    const alertRef = await addDoc(collection(db, path), {
      senderUid: params.sender.uid,
      senderName: clampString(params.sender.fullName, SCHEMA_LIMITS.NAME_MAX),
      senderPhone: clampString(params.sender.phone, SCHEMA_LIMITS.PHONE_MAX),
      messageType: params.messageType,
      messageText: clampString(params.messageText, SCHEMA_LIMITS.ALERT_TEXT_MAX),
      hasLocation: params.hasLocation,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      recipientUids: recipients,
      status: 'sos_sent',
      acknowledgedByUid: '',
      acknowledgedByName: '',
      resolvedByUid: '',
      resolvedByName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.hasLocation && recipients.length > 0) {
      await addDoc(collection(db, 'locationHistory'), {
        userId: params.sender.uid,
        userName: clampString(params.sender.fullName, SCHEMA_LIMITS.NAME_MAX),
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        addressLabel: `SOS Alert (${formatCoordsLabel(coords.latitude, coords.longitude)})`,
        source: 'sos_alert',
        authorizedViewerUids: recipients,
        recordedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await Promise.all(
      recipients.map((recipientUid) =>
        createSafetyNotification({
          recipientUid,
          senderUid: params.sender.uid,
          senderName: params.sender.fullName,
          type: 'sos_received',
          title: `EMERGENCY SOS from ${params.sender.fullName}`,
          body: `${params.messageText}${
            params.hasLocation
              ? ` — Coordinates: ${formatCoordsLabel(coords.latitude, coords.longitude)}`
              : ' — Location unavailable'
          }`,
          relatedId: alertRef.id,
        })
      )
    );

    return alertRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEmergencyAlertStatus(params: {
  alert: EmergencyAlert;
  nextStatus: AlertStatus;
  actor: UserProfile;
}): Promise<void> {
  const path = `emergencyAlerts/${params.alert.id}`;
  const payload: Record<string, unknown> = {
    status: params.nextStatus,
    updatedAt: serverTimestamp(),
  };

  if (params.nextStatus === 'acknowledged') {
    payload.acknowledgedByUid = params.actor.uid;
    payload.acknowledgedByName = clampString(params.actor.fullName, SCHEMA_LIMITS.NAME_MAX);
  }
  if (params.nextStatus === 'resolved') {
    payload.resolvedByUid = params.actor.uid;
    payload.resolvedByName = clampString(params.actor.fullName, SCHEMA_LIMITS.NAME_MAX);
  }

  try {
    await updateDoc(doc(db, 'emergencyAlerts', params.alert.id), payload);

    // Notify counterpart(s)
    if (params.nextStatus === 'acknowledged' && params.actor.uid !== params.alert.senderUid) {
      await createSafetyNotification({
        recipientUid: params.alert.senderUid,
        senderUid: params.actor.uid,
        senderName: params.actor.fullName,
        type: 'sos_acknowledged',
        title: `${params.actor.fullName} acknowledged your SOS`,
        body: `Help is on the way. ${params.actor.fullName} received your alert and acknowledged assistance.`,
        relatedId: params.alert.id,
      });
    } else if (params.nextStatus === 'resolved') {
      const targets =
        params.actor.uid === params.alert.senderUid
          ? params.alert.recipientUids
          : [params.alert.senderUid];
      await Promise.all(
        targets
          .filter((t) => t !== params.actor.uid)
          .map((recipientUid) =>
            createSafetyNotification({
              recipientUid,
              senderUid: params.actor.uid,
              senderName: params.actor.fullName,
              type: 'sos_resolved',
              title: `SOS alert marked resolved`,
              body: `${params.actor.fullName} marked the emergency alert as resolved.`,
              relatedId: params.alert.id,
            })
          )
      );
    } else if (params.nextStatus === 'cancelled') {
      await Promise.all(
        params.alert.recipientUids
          .filter((t) => t !== params.actor.uid)
          .map((recipientUid) =>
            createSafetyNotification({
              recipientUid,
              senderUid: params.actor.uid,
              senderName: params.actor.fullName,
              type: 'sos_cancelled',
              title: `${params.actor.fullName} cancelled the SOS alert`,
              body: `${params.actor.fullName} marked their recent emergency alert as accidental / cancelled.`,
              relatedId: params.alert.id,
            })
          )
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSafetyNotification(params: {
  recipientUid: string;
  senderUid: string;
  senderName: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedId?: string;
}): Promise<void> {
  if (params.recipientUid === params.senderUid) return;
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      recipientUid: params.recipientUid,
      senderUid: params.senderUid,
      senderName: clampString(params.senderName, SCHEMA_LIMITS.NAME_MAX),
      type: params.type,
      title: clampString(params.title, SCHEMA_LIMITS.NOTIF_TITLE_MAX),
      body: clampString(params.body, SCHEMA_LIMITS.NOTIF_BODY_MAX),
      relatedId: clampString(params.relatedId || '', 128),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if relationship was removed simultaneously, but still log structured error
    console.error('Notification creation skipped:', error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    notificationIds.slice(0, 100).forEach((id) => {
      batch.update(doc(db, 'notifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotificationItem(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
