export type RecoveryStatus = 'Pending' | 'Under Review' | 'Resolved' | 'Rejected';

export type SupportTicketStatus = 'Open' | 'In Progress' | 'Closed';

export const LOGIN_METHODS = [
  'Google Play Games',
  'Apple ID / Game Center',
  'Facebook',
  'X (Twitter)',
  'VK',
  'Phone / Email Link',
  'Guest Account',
] as const;

export const LOGIN_ISSUES = [
  'Hacked or Stolen Account',
  'Lost Access to Linked Social Account',
  'Unlinked or Overwritten Login Method',
  '2FA or Device Verification Lockout',
  'Account Suspended or Compromised',
  'Lost Guest Account After Device Switch',
] as const;

export interface RecoveryRequestPublic {
  id: string;
  requestNumber: string;
  uid: string;
  nickname: string;
  previousLoginMethod: string;
  currentIssue: string;
  accountCreatedDate: string;
  lastLoginDate: string;
  maskedEmail: string;
  status: RecoveryStatus;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryRequestAdmin extends RecoveryRequestPublic {
  contactEmail: string;
  problemDescription: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  name: string;
  email: string;
  requestNumber?: string;
  uid?: string;
  topic: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuthStatus {
  needsSetup: boolean;
  configuredViaEnv: boolean;
  authenticated: boolean;
}
