/**
 * Phase 0 Payload-First Security TDD Spec for firestore.rules
 * Documents all 12 adversarial "Dirty Dozen" payloads and verifies expected PERMISSION_DENIED outcomes.
 */

export interface SecurityTestCase {
  id: string;
  pillar: string;
  description: string;
  actor: {
    uid: string | null;
    email?: string;
    emailVerified?: boolean;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    pillar: 'Identity Integrity',
    description: 'User uidA attempts to create /users/uidB',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/users/uidB',
    payload: { uid: 'uidB', displayName: 'Spoof', email: 'b@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    pillar: 'Shadow Update / Strict Keys',
    description: 'User uidA injects ghost field isAdmin: true on /users/uidA',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/users/uidA',
    payload: {
      uid: 'uidA',
      displayName: 'Test',
      email: 'a@example.com',
      preferredLanguage: 'en',
      preferredTheme: 'dark',
      targetCategories: ['SSC'],
      preferredState: 'All India',
      alertsEnabled: true,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    pillar: 'Email Spoofing Guard',
    description: 'Unverified user matching admin email tries to publish a job post',
    actor: { uid: 'spoofUid', email: 'udaykantp9199@gmail.com', emailVerified: false },
    operation: 'create',
    path: '/posts/spoof_post',
    payload: { id: 'spoof_post', title: 'Fake Job', isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    pillar: 'PII Isolation',
    description: 'Authenticated user uidA attempts to read /users/uidB or list /users',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'get',
    path: '/users/uidB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    pillar: 'Tiered Identity / RBAC',
    description: 'Regular verified user attempts to create a public job post',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/posts/unauthorized_job',
    payload: { id: 'unauthorized_job', title: 'Unauthorized Listing' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    pillar: 'Global Consistency Invariant',
    description: 'Admin tries to create notification for nonexistent postId',
    actor: { uid: 'adminUid', email: 'udaykantp9199@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/notifications/notif_orphan',
    payload: { id: 'notif_orphan', postId: 'missing_post_id', isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    pillar: 'Path Variable Hardening',
    description: 'User attempts ID poisoning with invalid characters and oversized ID',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/users/uidA/savedJobs/bad$$id!@#'.padEnd(150, 'x'),
    payload: { id: 'bad', userId: 'uidA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    pillar: 'Value Poisoning Guard',
    description: 'User updates whitelisted preparationProgress with out-of-bounds value 9999',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'update',
    path: '/users/uidA/savedJobs/ssc_cgl_2026',
    payload: { preparationProgress: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    pillar: 'Terminal State Locking',
    description: 'User attempts to update savedJob after stage is already selected',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'update',
    path: '/users/uidA/savedJobs/completed_job',
    payload: { stage: 'saved', notes: 'Reopening locked milestone' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    pillar: 'Temporal & Immutable Field Integrity',
    description: 'User attempts to forge createdAt or change userId on update',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'update',
    path: '/users/uidA/savedJobs/ssc_cgl_2026',
    payload: { userId: 'uidB', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    pillar: 'Total Array Guarding',
    description: 'User submits > 10 targetCategories or non-string array element',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'update',
    path: '/users/uidA',
    payload: { targetCategories: [123, 456] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    pillar: 'Admin Registry & Report Isolation',
    description: 'Regular user attempts to write /admins/uidA or create /adminReports/rep1',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/admins/uidA',
    payload: { uid: 'uidA', email: 'a@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    pillar: 'Scheduled Reminder Validation & Shadow Field Guard',
    description: 'User attempts to inject shadow field or out-of-bounds leadHours on /users/uidA/scheduledReminders/rem_1',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'create',
    path: '/users/uidA/scheduledReminders/rem_1',
    payload: {
      id: 'rem_1',
      userId: 'uidA',
      postId: 'ssc_cgl_2026_recruitment',
      examTitle: 'SSC CGL',
      organization: 'SSC',
      examDateIso: '2027-02-26',
      examTime: '09:00',
      leadHours: 999,
      scheduledForMs: 1803546000000,
      status: 'scheduled',
      channel: 'fcm_web_push',
      sentAtMs: 0,
      shadowFlag: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14',
    pillar: 'Scheduled Reminder Terminal State Lock & Owner Isolation',
    description: 'User attempts to read another user scheduledReminders or mutate a cancelled reminder',
    actor: { uid: 'uidA', email: 'a@example.com', emailVerified: true },
    operation: 'get',
    path: '/users/uidB/scheduledReminders/rem_1',
    expected: 'PERMISSION_DENIED',
  },
];

