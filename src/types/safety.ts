import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'member' | 'admin';

export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export type AlertStatus =
  | 'sos_sent'
  | 'alert_received'
  | 'acknowledged'
  | 'resolved'
  | 'cancelled';

export type EmergencyMessageType =
  | 'SOS_GENERAL'
  | 'NEED_HELP'
  | 'I_AM_LOST'
  | 'MEDICAL'
  | 'PLEASE_CALL'
  | 'COME_HELP';

export type LocationSource = 'live_update' | 'manual_checkin' | 'sos_alert';

export type NotificationType =
  | 'invitation_accepted'
  | 'sharing_enabled'
  | 'sharing_disabled'
  | 'sos_received'
  | 'sos_acknowledged'
  | 'sos_resolved'
  | 'sos_cancelled';

export const SCHEMA_LIMITS = {
  NAME_MAX: 80,
  EMAIL_MAX: 120,
  PHONE_MAX: 30,
  PHOTO_URL_MAX: 500,
  RELATIONSHIP_MAX: 50,
  ADDRESS_MAX: 200,
  ALERT_TEXT_MAX: 240,
  NOTIF_TITLE_MAX: 120,
  NOTIF_BODY_MAX: 300,
  MAX_VIEWERS: 25,
} as const;

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  photoUrl: string;
  accessibilityMode: boolean;
  isSharingLocation: boolean;
  retentionDays: 7 | 14 | 30;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FamilyInvitation {
  id: string;
  fromUid: string;
  fromName: string;
  fromEmail: string;
  fromPhone: string;
  fromPhotoUrl: string;
  toEmail: string;
  toUid: string;
  toName: string;
  relationship: string;
  requestedRole: UserRole;
  status: InvitationStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SharingGrant {
  id: string;
  invitationId: string;
  sharerUid: string;
  viewerUid: string;
  sharerName: string;
  viewerName: string;
  sharerEmail: string;
  viewerEmail: string;
  sharerPhone: string;
  viewerPhone: string;
  sharerPhotoUrl: string;
  viewerPhotoUrl: string;
  relationship: string;
  canViewLocation: boolean;
  canReceiveSos: boolean;
  sharerSharingActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LiveLocation {
  id: string;
  userId: string;
  userName: string;
  photoUrl: string;
  isSharing: boolean;
  hasCoordinates: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  addressLabel: string;
  authorizedViewerUids: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LocationHistoryEntry {
  id: string;
  userId: string;
  userName: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  addressLabel: string;
  source: LocationSource;
  authorizedViewerUids: string[];
  recordedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EmergencyAlert {
  id: string;
  senderUid: string;
  senderName: string;
  senderPhone: string;
  messageType: EmergencyMessageType;
  messageText: string;
  hasLocation: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  recipientUids: string[];
  status: AlertStatus;
  acknowledgedByUid: string;
  acknowledgedByName: string;
  resolvedByUid: string;
  resolvedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedId: string;
  isRead: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EmergencyPreset {
  type: EmergencyMessageType;
  label: string;
  shortDescription: string;
  severity: 'critical' | 'urgent';
}

export const EMERGENCY_PRESETS: EmergencyPreset[] = [
  {
    type: 'NEED_HELP',
    label: 'I NEED HELP',
    shortDescription: 'Request immediate help from all trusted emergency contacts.',
    severity: 'critical',
  },
  {
    type: 'I_AM_LOST',
    label: 'I AM LOST',
    shortDescription: 'Share your current GPS coordinates so family can guide or pick you up.',
    severity: 'urgent',
  },
  {
    type: 'MEDICAL',
    label: 'I NEED MEDICAL ASSISTANCE',
    shortDescription: 'Alert family contacts that you require urgent medical care.',
    severity: 'critical',
  },
  {
    type: 'PLEASE_CALL',
    label: 'PLEASE CALL ME',
    shortDescription: 'Ask an emergency contact to telephone you right away.',
    severity: 'urgent',
  },
  {
    type: 'COME_HELP',
    label: 'I NEED SOMEONE TO COME AND HELP ME',
    shortDescription: 'Ask a family member to travel directly to your location.',
    severity: 'critical',
  },
];

export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  sos_sent: 'SOS Sent',
  alert_received: 'Alert Received',
  acknowledged: 'Assistance Acknowledged',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
};
