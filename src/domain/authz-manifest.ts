/**
 * Canonical 2earl Ecosystem Service & Authz Manifest for `hr` (https://hr.2earl.com).
 * Matches `login`'s `ServiceAuthz` schema (`2earl/login/src/authz/types.ts`).
 */

export const HR_SCOPES = [
  'hr:console',
  'hr:jobs.read',
  'hr:jobs.write',
  'hr:candidates.read',
  'hr:candidates.write',
  'hr:people.read',
  'hr:people.write',
  'hr:org.admin',
] as const;

export type HrScope = (typeof HR_SCOPES)[number];

export const HR_PERMISSIONS = [
  'hr:jobs.read',
  'hr:jobs.write',
  'hr:candidates.read',
  'hr:candidates.write',
  'hr:people.read',
  'hr:people.write',
  'hr:leave.read',
  'hr:leave.write',
  'hr:leave.approve',
  'hr:audit.read',
  'hr:org.admin',
  'hr:tenants.manage',
  'hr:support.read',
] as const;

export type HrPermission = (typeof HR_PERMISSIONS)[number];

export interface SystemRole {
  readonly name: string;
  readonly permissions: readonly HrPermission[];
  readonly assignable: 'org' | 'platform';
  readonly privileged?: boolean;
}

export interface ServiceAuthzManifest {
  readonly id: 'hr';
  readonly name: string;
  readonly resource: 'https://hr.2earl.com';
  readonly scopes: Readonly<Record<HrScope, string>>;
  readonly organizationEvents: true;
  readonly deletionBinding: 'HR_EVENTS';
  readonly authz: {
    readonly customers: true;
    readonly enrolOnInvite: true;
    readonly selfService: true;
    readonly enrolPermission: 'hr:tenants.manage';
    readonly supportRole: 'hr:support';
    readonly resourceTypes: readonly string[];
    readonly permissions: Readonly<Record<HrPermission, string>>;
    readonly roles: Readonly<Record<string, SystemRole>>;
    readonly orgDefaults: Readonly<Record<'owner' | 'admin' | 'auditor' | 'member', string>>;
    readonly staffDefaults: Readonly<Record<'owner' | 'admin' | 'support', string>>;
    /** HR's support side is only for its team on login (login DESIGN §4.58). */
    readonly teamDefaults: Readonly<
      Partial<Record<'owner' | 'admin' | 'auditor' | 'member', string>>
    >;
    readonly scopeGrants: Readonly<Record<HrScope, readonly HrPermission[] | '*'>>;
  };
}

export const HR_SERVICE_MANIFEST: ServiceAuthzManifest = {
  id: 'hr',
  name: '2earl HR',
  resource: 'https://hr.2earl.com',
  scopes: {
    'hr:console': 'Access the 2earl HR console',
    'hr:jobs.read': 'Read job openings',
    'hr:jobs.write': 'Create, update, and publish job openings',
    'hr:candidates.read': 'Read candidate applications and interview feedback',
    'hr:candidates.write': 'Manage candidate pipeline stages and submit feedback',
    'hr:people.read': 'Read employee and contractor directory',
    'hr:people.write': 'Manage employee profiles, onboarding, and leave',
    'hr:org.admin': 'Manage organization HR settings, SSO/SCIM, and compliance',
  },
  organizationEvents: true,
  deletionBinding: 'HR_EVENTS',
  authz: {
    customers: true,
    enrolOnInvite: true,
    selfService: true,
    enrolPermission: 'hr:tenants.manage',
    supportRole: 'hr:support',
    resourceTypes: ['job', 'candidate', 'person', 'leave_request', 'org'],
    permissions: {
      'hr:jobs.read': 'View job openings',
      'hr:jobs.write': 'Create, edit, publish, and close job openings',
      'hr:candidates.read': 'View candidate applications and structured feedback',
      'hr:candidates.write': 'Move candidate pipeline stages and record feedback',
      'hr:people.read': 'View people directory and onboarding status',
      'hr:people.write': 'Create and update people profiles, SCIM groups, and onboarding',
      'hr:leave.read': 'View leave policies, balances, and requests',
      'hr:leave.write': 'Submit and cancel leave requests',
      'hr:leave.approve': 'Approve or reject leave requests and manage policies',
      'hr:audit.read': 'Read immutable organization audit logs',
      'hr:org.admin': 'Manage organization HR settings, SSO/SCIM, and data retention',
      'hr:tenants.manage': 'Enrol and manage HR tenant organizations (platform)',
      'hr:support.read': 'Inspect tenant status for platform support',
    },
    roles: {
      'hr:org_owner': {
        name: 'HR Organization Owner',
        assignable: 'org',
        privileged: true,
        permissions: [
          'hr:jobs.read',
          'hr:jobs.write',
          'hr:candidates.read',
          'hr:candidates.write',
          'hr:people.read',
          'hr:people.write',
          'hr:leave.read',
          'hr:leave.write',
          'hr:leave.approve',
          'hr:audit.read',
          'hr:org.admin',
        ],
      },
      'hr:people_admin': {
        name: 'People and Compliance Admin',
        assignable: 'org',
        privileged: true,
        permissions: [
          'hr:jobs.read',
          'hr:people.read',
          'hr:people.write',
          'hr:leave.read',
          'hr:leave.write',
          'hr:leave.approve',
          'hr:audit.read',
          'hr:org.admin',
        ],
      },
      'hr:recruiter': {
        name: 'Recruiter',
        assignable: 'org',
        permissions: [
          'hr:jobs.read',
          'hr:jobs.write',
          'hr:candidates.read',
          'hr:candidates.write',
          'hr:people.read',
        ],
      },
      'hr:hiring_manager': {
        name: 'Hiring Manager',
        assignable: 'org',
        permissions: [
          'hr:jobs.read',
          'hr:candidates.read',
          'hr:candidates.write',
          'hr:people.read',
          'hr:leave.read',
          'hr:leave.approve',
        ],
      },
      'hr:viewer': {
        name: 'HR Viewer',
        assignable: 'org',
        permissions: ['hr:jobs.read', 'hr:people.read', 'hr:leave.read', 'hr:leave.write'],
      },
      'hr:support': {
        name: '2earl HR Support',
        assignable: 'platform',
        privileged: true,
        permissions: ['hr:tenants.manage', 'hr:support.read', 'hr:audit.read'],
      },
    },
    orgDefaults: {
      owner: 'hr:org_owner',
      admin: 'hr:people_admin',
      auditor: 'hr:viewer',
      member: 'hr:viewer',
    },
    staffDefaults: {
      owner: 'hr:support',
      admin: 'hr:support',
      support: 'hr:support',
    },
    teamDefaults: {
      owner: 'hr:support',
      admin: 'hr:support',
    },
    scopeGrants: {
      'hr:console': '*',
      'hr:jobs.read': ['hr:jobs.read'],
      'hr:jobs.write': ['hr:jobs.read', 'hr:jobs.write'],
      'hr:candidates.read': ['hr:candidates.read'],
      'hr:candidates.write': ['hr:candidates.read', 'hr:candidates.write'],
      'hr:people.read': ['hr:people.read', 'hr:leave.read'],
      'hr:people.write': [
        'hr:people.read',
        'hr:people.write',
        'hr:leave.read',
        'hr:leave.write',
        'hr:leave.approve',
      ],
      'hr:org.admin': ['hr:org.admin', 'hr:audit.read', 'hr:leave.approve'],
    },
  },
};
