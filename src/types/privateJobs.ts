export type PrivateJobWorkMode = 'Remote' | 'Hybrid' | 'Onsite';

export type PrivateJobDepartment =
  | 'Engineering'
  | 'Data & AI'
  | 'Product & Design'
  | 'Business & Sales'
  | 'Operations & Supply Chain'
  | 'Finance & Legal'
  | 'Marketing & Growth'
  | 'Customer Support'
  | 'HR & People'
  | 'General';

export interface PrivateJobDetailSection {
  heading: string;
  items: string[];
}

export interface PrivateJob {
  id: string;
  title: string;
  company: string;
  companySlug: string;
  location: string;
  city: string;
  workMode: PrivateJobWorkMode;
  department: PrivateJobDepartment;
  employmentType: string;
  experienceLevel: string;
  applyUrl: string;
  companyCareersUrl: string;
  sourcePlatform: 'Greenhouse' | 'Lever' | 'Remotive';
  postedAtMs: number;
  summary: string;
  highlights: string[];
  descriptionParagraphs?: string[];
  detailSections?: PrivateJobDetailSection[];
}

export interface PrivateJobsPayload {
  jobs: PrivateJob[];
  companies: string[];
  cities: string[];
  departments: PrivateJobDepartment[];
  lastSyncedAt: number;
  nextSyncAt: number;
  totalJobs: number;
  syncing: boolean;
}

export interface PrivateJobDetailPayload {
  job: PrivateJob;
  relatedJobs: PrivateJob[];
  hydrated: boolean;
}

export const ALL_PRIVATE_DEPARTMENTS: PrivateJobDepartment[] = [
  'Engineering',
  'Data & AI',
  'Product & Design',
  'Business & Sales',
  'Operations & Supply Chain',
  'Finance & Legal',
  'Marketing & Growth',
  'Customer Support',
  'HR & People',
  'General',
];
