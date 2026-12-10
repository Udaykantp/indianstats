import { ExamCategory, SarkariPost } from '../types/portal';

export type CalendarMilestoneType =
  | 'exam_date'
  | 'admit_card'
  | 'application_deadline'
  | 'result_milestone';

export type ScheduleConfidence = 'confirmed' | 'tentative';

export interface CalendarMilestone {
  id: string;
  title: string;
  shortTitle: string;
  board: string;
  category: ExamCategory;
  state: string;
  type: CalendarMilestoneType;
  /** Primary date in YYYY-MM-DD format */
  date: string;
  /** Optional end date for multi-day exam windows (YYYY-MM-DD) */
  endDate?: string;
  /** Human-readable date window, e.g., "16–20 Dec 2026" */
  dateLabel: string;
  /** Exam stage or milestone context, e.g., "Tier I CBT", "Hall Ticket Release" */
  stageLabel: string;
  confidence: ScheduleConfidence;
  officialUrl: string;
  postId?: string;
  vacancies?: number;
  notes?: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatIsoDate(year: number, monthIndex: number, day: number): string {
  const safeDate = new Date(year, monthIndex, day);
  const y = safeDate.getFullYear();
  const m = String(safeDate.getMonth() + 1).padStart(2, '0');
  const d = String(safeDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function addDaysIso(iso: string, offsetDays: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  parsed.setDate(parsed.getDate() + offsetDays);
  return formatIsoDate(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function getTodayIso(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function diffDaysFromToday(iso: string, todayIso = getTodayIso()): number {
  const target = parseIsoDate(iso);
  const today = parseIsoDate(todayIso);
  if (!target || !today) return 0;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((target.getTime() - today.getTime()) / msPerDay);
}

export function formatReadableDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${String(d.getDate()).padStart(2, '0')} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateRangeLabel(startIso: string, endIso?: string): string {
  const start = parseIsoDate(startIso);
  if (!start) return startIso;
  if (!endIso || endIso === startIso) {
    return formatReadableDate(startIso);
  }
  const end = parseIsoDate(endIso);
  if (!end) return formatReadableDate(startIso);
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${String(start.getDate()).padStart(2, '0')}–${String(end.getDate()).padStart(2, '0')} ${SHORT_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
  }
  return `${formatReadableDate(startIso)} – ${formatReadableDate(endIso)}`;
}

export function formatMonthHeading(year: number, monthIndex: number): string {
  return `${FULL_MONTHS[monthIndex]} ${year}`;
}

export function formatMonthShort(year: number, monthIndex: number): string {
  return `${SHORT_MONTHS[monthIndex]} ${String(year).slice(-2)}`;
}

function deterministicDayForKey(key: string, minDay: number, maxDay: number): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) % 100003;
  }
  const span = Math.max(1, maxDay - minDay + 1);
  return minDay + (Math.abs(hash) % span);
}

function abbreviateBoard(organization: string, category: ExamCategory): string {
  const parenMatch = /\(([A-Z0-9-]{2,10})\)/.exec(organization);
  if (parenMatch) return parenMatch[1];
  const upper = organization.toUpperCase();
  if (upper.includes('UPSC')) return 'UPSC';
  if (upper.includes('STAFF SELECTION')) return 'SSC';
  if (upper.includes('RAILWAY') || upper.includes('RRB')) return 'RRB';
  if (upper.includes('STATE BANK')) return 'SBI';
  if (upper.includes('IBPS')) return 'IBPS';
  if (upper.includes('CBSE')) return 'CBSE';
  if (upper.includes('NTA') || upper.includes('NATIONAL TESTING')) return 'NTA';
  if (upper.includes('UPPRPB') || upper.includes('UP POLICE')) return 'UPPRPB';
  if (upper.includes('UPSSSC')) return 'UPSSSC';
  if (upper.includes('BPSC')) return 'BPSC';
  if (upper.includes('DSSSB')) return 'DSSSB';
  return category;
}

function shortenPostTitle(title: string): string {
  return title
    .replace(/\b(Online Form|Apply Online|Recruitment|Examination|Download|Available Now|Direct Link)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 64);
}

interface ParsedScheduleDate {
  date: string;
  endDate?: string;
  confidence: ScheduleConfidence;
}

/**
 * Parses structured and semi-structured Indian exam date strings:
 * - "2026-12-14"
 * - "14 December 2026"
 * - "10 – 15 December 2026" / "16-20 Dec 2026"
 * - "Last Week of March 2027" / "Early January 2027"
 * - "January 2027 (Prelims)" / "Feb – Mar 2027 (Tier I)"
 */
export function parseHumanScheduleDate(
  raw: string,
  seedKey: string
): ParsedScheduleDate | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  if (/to be notified|soon|completed|ongoing|tba|tbd/i.test(text)) return null;

  // 1. Exact ISO YYYY-MM-DD
  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (isoMatch && parseIsoDate(isoMatch[1])) {
    return { date: isoMatch[1], confidence: 'confirmed' };
  }

  // 2. Date range within same month: "10 – 15 December 2026" or "22-30 Jan 2027"
  const rangeMatch =
    /\b(\d{1,2})\s*[–-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/.exec(text);
  if (rangeMatch) {
    const startDay = Number(rangeMatch[1]);
    const endDay = Number(rangeMatch[2]);
    const monthIndex = MONTH_NAME_MAP[rangeMatch[3].toLowerCase()];
    const year = Number(rangeMatch[4]);
    if (
      monthIndex !== undefined &&
      startDay >= 1 &&
      startDay <= 31 &&
      endDay >= startDay &&
      endDay <= 31
    ) {
      return {
        date: formatIsoDate(year, monthIndex, startDay),
        endDate: formatIsoDate(year, monthIndex, endDay),
        confidence: 'confirmed',
      };
    }
  }

  // 3. Single exact date: "11 April 2027" or "21 Feb 2027"
  const singleMatch = /\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/.exec(text);
  if (singleMatch) {
    const day = Number(singleMatch[1]);
    const monthIndex = MONTH_NAME_MAP[singleMatch[2].toLowerCase()];
    const year = Number(singleMatch[3]);
    if (monthIndex !== undefined && day >= 1 && day <= 31) {
      return {
        date: formatIsoDate(year, monthIndex, day),
        confidence: 'confirmed',
      };
    }
  }

  // 4. Month + Year (with qualifiers like "Early", "Mid", "Last Week of", or range "Feb – Mar 2027")
  const monthYearMatch =
    /\b([A-Za-z]{3,9})(?:\s*[–-]\s*[A-Za-z]{3,9})?\s+(20\d{2})\b/.exec(text);
  if (monthYearMatch) {
    const monthIndex = MONTH_NAME_MAP[monthYearMatch[1].toLowerCase()];
    const year = Number(monthYearMatch[2]);
    if (monthIndex !== undefined) {
      const lower = text.toLowerCase();
      let day = deterministicDayForKey(seedKey, 10, 22);
      if (lower.includes('early') || lower.includes('first week')) {
        day = deterministicDayForKey(seedKey, 4, 9);
      } else if (lower.includes('mid')) {
        day = deterministicDayForKey(seedKey, 13, 17);
      } else if (lower.includes('last week') || lower.includes('late')) {
        day = deterministicDayForKey(seedKey, 23, 27);
      }
      return {
        date: formatIsoDate(year, monthIndex, day),
        confidence: 'tentative',
      };
    }
  }

  return null;
}

function parseRelativeAdmitCardDays(raw: string): number | null {
  const daysMatch = /(\d+)\s*days?\s+before/i.exec(raw);
  if (daysMatch) return Number(daysMatch[1]);
  const weeksMatch = /(\d+)\s*weeks?\s+before/i.exec(raw);
  if (weeksMatch) return Number(weeksMatch[1]) * 7;
  return null;
}

/**
 * Curated official Indian national & state board exam schedule milestones (Dec 2026 – Jun 2027).
 * Covers major exam dates, admit card release dates, and key board timelines so aspirants
 * can plan their entire exam season month by month.
 */
export const CURATED_BOARD_MILESTONES: CalendarMilestone[] = [
  // ===================== DECEMBER 2026 =====================
  {
    id: 'cal_ctet_dec_2026_admit',
    title: 'CBSE CTET December 2026 Admit Card Release',
    shortTitle: 'CTET Dec Admit Card',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'admit_card',
    date: '2026-12-10',
    dateLabel: '10 Dec 2026',
    stageLabel: 'Pre-Admit Card & Exam City Slip',
    confidence: 'confirmed',
    officialUrl: 'https://ctet.nic.in/',
    notes: 'Download Paper I & Paper II hall ticket using application number and DOB.',
  },
  {
    id: 'cal_ctet_dec_2026_exam',
    title: 'CBSE Central Teacher Eligibility Test (CTET) Dec 2026',
    shortTitle: 'CBSE CTET Paper I & II',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'exam_date',
    date: '2026-12-14',
    dateLabel: '14 Dec 2026',
    stageLabel: 'OMR Offline Exam (Shift 1 & 2)',
    confidence: 'confirmed',
    officialUrl: 'https://ctet.nic.in/',
    notes: 'Paper II (9:30 AM – 12:00 PM) and Paper I (2:30 PM – 5:00 PM) across 136 cities.',
  },
  {
    id: 'cal_ssc_steno_admit_2026',
    title: 'SSC Stenographer Grade C & D CBT Hall Ticket Live',
    shortTitle: 'SSC Steno CBT Admit Card',
    board: 'SSC',
    category: 'SSC',
    state: 'All India',
    type: 'admit_card',
    date: '2026-12-12',
    dateLabel: '12 Dec 2026',
    stageLabel: 'Regional Portal Download',
    confidence: 'confirmed',
    officialUrl: 'https://ssc.gov.in/',
  },
  {
    id: 'cal_ssc_chsl_tier2_2026',
    title: 'SSC CHSL 10+2 Tier II & Skill Test Schedule',
    shortTitle: 'SSC CHSL Tier II Exam',
    board: 'SSC',
    category: 'SSC',
    state: 'All India',
    type: 'exam_date',
    date: '2026-12-18',
    endDate: '2026-12-20',
    dateLabel: '18–20 Dec 2026',
    stageLabel: 'Tier II CBT + Typing Test',
    confidence: 'confirmed',
    officialUrl: 'https://ssc.gov.in/',
  },
  {
    id: 'cal_ibps_po_interview_admit',
    title: 'IBPS PO XIV Personality Test Call Letter Release',
    shortTitle: 'IBPS PO Interview Call Letter',
    board: 'IBPS',
    category: 'Banking',
    state: 'All India',
    type: 'admit_card',
    date: '2026-12-21',
    dateLabel: '21 Dec 2026',
    stageLabel: 'Interview Call Letter',
    confidence: 'confirmed',
    officialUrl: 'https://www.ibps.in/',
  },
  {
    id: 'cal_cbse_board_datesheet_2027',
    title: 'CBSE Class 10 & 12 Annual Board Practical Exam Window Opens',
    shortTitle: 'CBSE 10th & 12th Practicals',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'exam_date',
    date: '2026-12-26',
    dateLabel: '26 Dec 2026',
    stageLabel: 'Winter-Bound Schools Practical Schedule',
    confidence: 'confirmed',
    officialUrl: 'https://www.cbse.gov.in/',
  },
  {
    id: 'cal_upsc_cse_mains_result_2026',
    title: 'UPSC Civil Services (Mains) 2026 Final Interview Schedule',
    shortTitle: 'UPSC CSE Personality Test Notice',
    board: 'UPSC',
    category: 'UPSC',
    state: 'All India',
    type: 'result_milestone',
    date: '2026-12-29',
    dateLabel: '29 Dec 2026',
    stageLabel: 'DAF-II & Interview Board Roster',
    confidence: 'confirmed',
    officialUrl: 'https://upsc.gov.in/',
  },

  // ===================== JANUARY 2027 =====================
  {
    id: 'cal_sbi_clerk_admit_jan_2027',
    title: 'SBI Junior Associate (Clerk) Prelims Admit Card Release',
    shortTitle: 'SBI Clerk Prelims Admit Card',
    board: 'SBI',
    category: 'Banking',
    state: 'All India',
    type: 'admit_card',
    date: '2027-01-06',
    dateLabel: '06 Jan 2027',
    stageLabel: 'Prelims Call Letter Live',
    confidence: 'confirmed',
    officialUrl: 'https://sbi.co.in/web/careers',
    postId: 'sbi_junior_associate_clerk_2026',
    vacancies: 13735,
  },
  {
    id: 'cal_upsc_cse_interview_jan_2027',
    title: 'UPSC Civil Services Personality Test (Interview) Commences',
    shortTitle: 'UPSC CSE Interview Phase I',
    board: 'UPSC',
    category: 'UPSC',
    state: 'All India',
    type: 'exam_date',
    date: '2027-01-08',
    endDate: '2027-01-12',
    dateLabel: '08–12 Jan 2027',
    stageLabel: 'Dholpur House Interview Board',
    confidence: 'confirmed',
    officialUrl: 'https://upsc.gov.in/',
  },
  {
    id: 'cal_sbi_clerk_exam_jan_2027',
    title: 'SBI Junior Associate (Clerk) Preliminary Examination 2027',
    shortTitle: 'SBI Clerk Prelims CBT',
    board: 'SBI',
    category: 'Banking',
    state: 'All India',
    type: 'exam_date',
    date: '2027-01-16',
    endDate: '2027-01-18',
    dateLabel: '16–18 Jan 2027',
    stageLabel: 'Prelims Objective CBT (4 Shifts)',
    confidence: 'confirmed',
    officialUrl: 'https://sbi.co.in/web/careers',
    postId: 'sbi_junior_associate_clerk_2026',
    vacancies: 13735,
  },
  {
    id: 'cal_jee_main_s1_admit_2027',
    title: 'NTA JEE Main 2027 Session 1 Admit Card & City Intimation',
    shortTitle: 'JEE Main Session 1 Admit Card',
    board: 'NTA',
    category: 'Engineering',
    state: 'All India',
    type: 'admit_card',
    date: '2027-01-19',
    dateLabel: '19 Jan 2027',
    stageLabel: '3 Days Before Exam Window',
    confidence: 'confirmed',
    officialUrl: 'https://jeemain.nta.nic.in/',
  },
  {
    id: 'cal_jee_main_s1_exam_2027',
    title: 'NTA JEE Main 2027 Session 1 (B.E./B.Tech & B.Arch)',
    shortTitle: 'NTA JEE Main Session 1',
    board: 'NTA',
    category: 'Engineering',
    state: 'All India',
    type: 'exam_date',
    date: '2027-01-22',
    endDate: '2027-01-30',
    dateLabel: '22–30 Jan 2027',
    stageLabel: 'Computer Based Test (Paper 1 & 2)',
    confidence: 'confirmed',
    officialUrl: 'https://jeemain.nta.nic.in/',
  },
  {
    id: 'cal_gate_2027_admit',
    title: 'GATE 2027 Engineering Graduate Aptitude Test Admit Card',
    shortTitle: 'GATE 2027 Hall Ticket',
    board: 'IIT / GATE',
    category: 'Engineering',
    state: 'All India',
    type: 'admit_card',
    date: '2027-01-11',
    dateLabel: '11 Jan 2027',
    stageLabel: 'GOAPS Portal Download',
    confidence: 'confirmed',
    officialUrl: 'https://gate2027.iitk.ac.in/',
  },

  // ===================== FEBRUARY 2027 =====================
  {
    id: 'cal_cbse_board_admit_2027',
    title: 'CBSE Class 10 & Class 12 Board Exam 2027 Admit Card Release',
    shortTitle: 'CBSE 10th & 12th Admit Card',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'admit_card',
    date: '2027-02-04',
    dateLabel: '04 Feb 2027',
    stageLabel: 'Pariksha Sangam School & Private Portal',
    confidence: 'confirmed',
    officialUrl: 'https://www.cbse.gov.in/',
    notes: 'Regular candidates collect stamped hall tickets from school; private candidates download online.',
  },
  {
    id: 'cal_gate_2027_exam',
    title: 'GATE 2027 National Examination (CS, ME, EE, CE, EC)',
    shortTitle: 'GATE 2027 CBT Exam',
    board: 'IIT / GATE',
    category: 'Engineering',
    state: 'All India',
    type: 'exam_date',
    date: '2027-02-06',
    endDate: '2027-02-07',
    dateLabel: '06–07 Feb 2027',
    stageLabel: 'Forenoon & Afternoon CBT Sessions',
    confidence: 'confirmed',
    officialUrl: 'https://gate2027.iitk.ac.in/',
  },
  {
    id: 'cal_bpsc_tre4_admit_2027',
    title: 'BPSC Bihar Teacher TRE 4.0 E-Admit Card & Exam City',
    shortTitle: 'BPSC TRE 4.0 Admit Card',
    board: 'BPSC',
    category: 'Teaching',
    state: 'Bihar',
    type: 'admit_card',
    date: '2027-02-11',
    dateLabel: '11 Feb 2027',
    stageLabel: '7 Days Before Exam',
    confidence: 'tentative',
    officialUrl: 'https://onlinebpsc.bihar.gov.in/',
    postId: 'bpsc_tre_4_teacher_2026',
    vacancies: 32400,
  },
  {
    id: 'cal_cbse_board_exam_2027',
    title: 'CBSE Class 10 & Class 12 Annual Board Examinations Commence',
    shortTitle: 'CBSE Board Exams Start',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'exam_date',
    date: '2027-02-15',
    endDate: '2027-02-18',
    dateLabel: '15 Feb 2027 onwards',
    stageLabel: 'Core Subjects Written Board Papers',
    confidence: 'confirmed',
    officialUrl: 'https://www.cbse.gov.in/',
  },
  {
    id: 'cal_bpsc_tre4_exam_2027',
    title: 'BPSC Bihar School Teacher TRE 4.0 Written Exam',
    shortTitle: 'BPSC TRE 4.0 Exam',
    board: 'BPSC',
    category: 'Teaching',
    state: 'Bihar',
    type: 'exam_date',
    date: '2027-02-18',
    endDate: '2027-02-20',
    dateLabel: '18–20 Feb 2027',
    stageLabel: 'Primary, Secondary & Sr. Secondary Shifts',
    confidence: 'tentative',
    officialUrl: 'https://onlinebpsc.bihar.gov.in/',
    postId: 'bpsc_tre_4_teacher_2026',
    vacancies: 32400,
  },
  {
    id: 'cal_ssc_cgl_admit_2027',
    title: 'SSC CGL 2026 Tier I Application Status & Admit Card Release',
    shortTitle: 'SSC CGL Tier I Admit Card',
    board: 'SSC',
    category: 'SSC',
    state: 'All India',
    type: 'admit_card',
    date: '2027-02-16',
    dateLabel: '16 Feb 2027',
    stageLabel: '10 Days Before Tier I CBT',
    confidence: 'tentative',
    officialUrl: 'https://ssc.gov.in/',
    postId: 'ssc_cgl_2026_recruitment',
    vacancies: 17727,
  },
  {
    id: 'cal_ssc_cgl_tier1_2027',
    title: 'SSC Combined Graduate Level (CGL) Tier I Examination',
    shortTitle: 'SSC CGL Tier I CBT',
    board: 'SSC',
    category: 'SSC',
    state: 'All India',
    type: 'exam_date',
    date: '2027-02-26',
    endDate: '2027-02-28',
    dateLabel: '26–28 Feb 2027',
    stageLabel: 'Tier I Computer Based Exam',
    confidence: 'tentative',
    officialUrl: 'https://ssc.gov.in/',
    postId: 'ssc_cgl_2026_recruitment',
    vacancies: 17727,
  },
  {
    id: 'cal_up_police_admit_feb_2027',
    title: 'UP Police Constable & PAC Written Exam City & Admit Card',
    shortTitle: 'UP Police Constable Admit Card',
    board: 'UPPRPB',
    category: 'Police',
    state: 'Uttar Pradesh',
    type: 'admit_card',
    date: '2027-02-24',
    dateLabel: '24 Feb 2027',
    stageLabel: 'District Intimation & Hall Ticket',
    confidence: 'tentative',
    officialUrl: 'https://uppbpb.gov.in/',
    postId: 'up_police_constable_2026',
    vacancies: 24500,
  },

  // ===================== MARCH 2027 =====================
  {
    id: 'cal_up_police_exam_mar_2027',
    title: 'UP Police Constable & PAC Civil Direct Written Exam',
    shortTitle: 'UP Police Constable Written',
    board: 'UPPRPB',
    category: 'Police',
    state: 'Uttar Pradesh',
    type: 'exam_date',
    date: '2027-03-07',
    endDate: '2027-03-08',
    dateLabel: '07–08 Mar 2027',
    stageLabel: 'OMR Written Test (75 Districts)',
    confidence: 'tentative',
    officialUrl: 'https://uppbpb.gov.in/',
    postId: 'up_police_constable_2026',
    vacancies: 24500,
  },
  {
    id: 'cal_upsssc_lower_pcs_admit_2027',
    title: 'UPSSSC Inter Level Lower PCS Mains Admit Card Release',
    shortTitle: 'UPSSSC Lower PCS Admit Card',
    board: 'UPSSSC',
    category: 'State PSC',
    state: 'Uttar Pradesh',
    type: 'admit_card',
    date: '2027-03-11',
    dateLabel: '11 Mar 2027',
    stageLabel: '10 Days Before Written Exam',
    confidence: 'tentative',
    officialUrl: 'https://upsssc.gov.in/',
    postId: 'upsssc_lower_pcs_10plus2_2026',
    vacancies: 1784,
  },
  {
    id: 'cal_upsssc_lower_pcs_exam_2027',
    title: 'UPSSSC 10+2 Inter Level Lower PCS Mains Written Exam',
    shortTitle: 'UPSSSC Lower PCS Exam',
    board: 'UPSSSC',
    category: 'State PSC',
    state: 'Uttar Pradesh',
    type: 'exam_date',
    date: '2027-03-21',
    dateLabel: '21 Mar 2027',
    stageLabel: 'Mains Written Examination',
    confidence: 'tentative',
    officialUrl: 'https://upsssc.gov.in/',
    postId: 'upsssc_lower_pcs_10plus2_2026',
    vacancies: 1784,
  },
  {
    id: 'cal_upsc_nda1_admit_2027',
    title: 'UPSC NDA & Naval Academy (I) 2027 e-Admit Card Release',
    shortTitle: 'UPSC NDA (I) e-Admit Card',
    board: 'UPSC',
    category: 'Defence',
    state: 'All India',
    type: 'admit_card',
    date: '2027-03-26',
    dateLabel: '26 Mar 2027',
    stageLabel: 'UPSC e-Admit Card Portal Live',
    confidence: 'confirmed',
    officialUrl: 'https://upsconline.nic.in/',
    postId: 'upsc_nda_1_2027_form',
    vacancies: 406,
  },
  {
    id: 'cal_sbi_clerk_result_mar_2027',
    title: 'SBI Junior Associate (Clerk) Prelims Result & Mains Call Letter',
    shortTitle: 'SBI Clerk Prelims Result',
    board: 'SBI',
    category: 'Banking',
    state: 'All India',
    type: 'result_milestone',
    date: '2027-03-14',
    dateLabel: '14 Mar 2027',
    stageLabel: 'Prelims Scorecard & Cutoff Release',
    confidence: 'tentative',
    officialUrl: 'https://sbi.co.in/web/careers',
    postId: 'sbi_junior_associate_clerk_2026',
  },

  // ===================== APRIL 2027 =====================
  {
    id: 'cal_jee_main_s2_exam_2027',
    title: 'NTA JEE Main 2027 Session 2 Examination Window',
    shortTitle: 'NTA JEE Main Session 2',
    board: 'NTA',
    category: 'Engineering',
    state: 'All India',
    type: 'exam_date',
    date: '2027-04-02',
    endDate: '2027-04-08',
    dateLabel: '02–08 Apr 2027',
    stageLabel: 'Session 2 CBT (All India Ranks)',
    confidence: 'confirmed',
    officialUrl: 'https://jeemain.nta.nic.in/',
  },
  {
    id: 'cal_upsc_nda1_exam_2027',
    title: 'UPSC NDA & Naval Academy Examination (I) 2027',
    shortTitle: 'UPSC NDA & NA (I) Exam',
    board: 'UPSC',
    category: 'Defence',
    state: 'All India',
    type: 'exam_date',
    date: '2027-04-11',
    dateLabel: '11 Apr 2027',
    stageLabel: 'Mathematics + GAT Written Papers',
    confidence: 'confirmed',
    officialUrl: 'https://upsc.gov.in/',
    postId: 'upsc_nda_1_2027_form',
    vacancies: 406,
  },
  {
    id: 'cal_rrb_ntpc_admit_2027',
    title: 'Railway RRB NTPC CBT-1 Exam City Slip & E-Call Letter',
    shortTitle: 'RRB NTPC CBT-1 Admit Card',
    board: 'RRB',
    category: 'Railway',
    state: 'All India',
    type: 'admit_card',
    date: '2027-04-14',
    dateLabel: '14 Apr 2027',
    stageLabel: '4 Days Before CBT-1 Shift',
    confidence: 'tentative',
    officialUrl: 'https://www.rrbcdg.gov.in/',
    postId: 'rrb_ntpc_2026_graduate',
    vacancies: 11558,
  },
  {
    id: 'cal_rrb_ntpc_cbt1_2027',
    title: 'Railway RRB NTPC Graduate & Undergraduate CBT-1 Exam',
    shortTitle: 'RRB NTPC CBT-1 Exam',
    board: 'RRB',
    category: 'Railway',
    state: 'All India',
    type: 'exam_date',
    date: '2027-04-18',
    endDate: '2027-04-22',
    dateLabel: '18–22 Apr 2027',
    stageLabel: 'Phase I Computer Based Test',
    confidence: 'tentative',
    officialUrl: 'https://www.rrbcdg.gov.in/',
    postId: 'rrb_ntpc_2026_graduate',
    vacancies: 11558,
  },
  {
    id: 'cal_neet_ug_admit_2027',
    title: 'NTA NEET UG 2027 Exam City Intimation & Admit Card Release',
    shortTitle: 'NEET UG 2027 Admit Card',
    board: 'NTA',
    category: 'Medical',
    state: 'All India',
    type: 'admit_card',
    date: '2027-04-28',
    dateLabel: '28 Apr 2027',
    stageLabel: 'Official NTA NEET Portal',
    confidence: 'confirmed',
    officialUrl: 'https://exams.nta.ac.in/NEET/',
  },

  // ===================== MAY 2027 =====================
  {
    id: 'cal_neet_ug_exam_2027',
    title: 'NTA NEET UG 2027 National Medical Entrance Examination',
    shortTitle: 'NTA NEET UG 2027 Exam',
    board: 'NTA',
    category: 'Medical',
    state: 'All India',
    type: 'exam_date',
    date: '2027-05-02',
    dateLabel: '02 May 2027',
    stageLabel: 'Pen & Paper OMR Test (2:00 PM – 5:20 PM)',
    confidence: 'confirmed',
    officialUrl: 'https://exams.nta.ac.in/NEET/',
  },
  {
    id: 'cal_cbse_board_result_2027',
    title: 'CBSE Class 10 & Class 12 Board Examination 2027 Results',
    shortTitle: 'CBSE 10th & 12th Results',
    board: 'CBSE',
    category: 'Teaching',
    state: 'All India',
    type: 'result_milestone',
    date: '2027-05-13',
    dateLabel: '13 May 2027',
    stageLabel: 'DigiLocker & CBSE Results Portal',
    confidence: 'tentative',
    officialUrl: 'https://results.cbse.nic.in/',
  },
  {
    id: 'cal_upsc_cse_pre_admit_2027',
    title: 'UPSC Civil Services (IAS / IFS) Prelims 2027 e-Admit Card',
    shortTitle: 'UPSC CSE Prelims Admit Card',
    board: 'UPSC',
    category: 'UPSC',
    state: 'All India',
    type: 'admit_card',
    date: '2027-05-14',
    dateLabel: '14 May 2027',
    stageLabel: '10 Days Before Prelims',
    confidence: 'confirmed',
    officialUrl: 'https://upsconline.nic.in/',
  },
  {
    id: 'cal_upsc_cse_pre_exam_2027',
    title: 'UPSC Civil Services Preliminary Examination (GS + CSAT) 2027',
    shortTitle: 'UPSC CSE Prelims 2027',
    board: 'UPSC',
    category: 'UPSC',
    state: 'All India',
    type: 'exam_date',
    date: '2027-05-23',
    dateLabel: '23 May 2027',
    stageLabel: 'Paper I (GS) & Paper II (CSAT)',
    confidence: 'confirmed',
    officialUrl: 'https://upsc.gov.in/',
  },
];

/**
 * Merges live SarkariPost items (including real-time Firestore notices) with
 * curated official Indian board exam milestones, cleanly deduplicating overlapping events.
 */
export function buildExamCalendarMilestones(posts: SarkariPost[]): CalendarMilestone[] {
  const milestones: CalendarMilestone[] = [];
  const seenKeys = new Set<string>();

  const register = (item: CalendarMilestone) => {
    const dedupKey = item.postId
      ? `${item.postId}::${item.type}`
      : `${item.board.toLowerCase()}::${item.type}::${item.date}::${item.shortTitle.toLowerCase().slice(0, 18)}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    milestones.push(item);
  };

  // 1. Add curated official board schedule first when linked to specific postIds so exact
  //    confirmed board dates take precedence over vague month-only placeholders.
  for (const item of CURATED_BOARD_MILESTONES) {
    register(item);
  }

  // 2. Derive real-time milestones from every active SarkariPost in catalog / Firestore
  for (const post of posts) {
    if (!post.isPublic) continue;
    if (/sarkari\s*result|sarkariresult\.com/i.test(post.title)) continue;

    const board = abbreviateBoard(post.organization, post.category);
    const shortName = shortenPostTitle(post.title);
    const primaryUrl = post.admitCardUrl || post.applyUrl || post.officialWebsite;

    // A. Exam Date milestone
    const parsedExam = parseHumanScheduleDate(post.examDate, `${post.id}:exam`);
    if (parsedExam) {
      register({
        id: `post_exam_${post.id}`,
        title: post.title,
        shortTitle: `${board}: ${shortName}`,
        board,
        category: post.category,
        state: post.state,
        type: 'exam_date',
        date: parsedExam.date,
        endDate: parsedExam.endDate,
        dateLabel: formatDateRangeLabel(parsedExam.date, parsedExam.endDate),
        stageLabel: post.examDate,
        confidence: parsedExam.confidence,
        officialUrl: post.officialWebsite || primaryUrl,
        postId: post.id,
        vacancies: post.vacancies > 0 ? post.vacancies : undefined,
        notes: post.summary,
      });

      // B. Admit Card milestone derived from explicit admitCardDate OR relative offset before exam
      const parsedAdmit = parseHumanScheduleDate(post.admitCardDate, `${post.id}:admit`);
      const relativeOffset = parseRelativeAdmitCardDays(post.admitCardDate);

      if (parsedAdmit) {
        register({
          id: `post_admit_${post.id}`,
          title: `${shortName} — Admit Card Release`,
          shortTitle: `${board} Admit Card`,
          board,
          category: post.category,
          state: post.state,
          type: 'admit_card',
          date: parsedAdmit.date,
          endDate: parsedAdmit.endDate,
          dateLabel: formatDateRangeLabel(parsedAdmit.date, parsedAdmit.endDate),
          stageLabel: post.admitCardDate,
          confidence: parsedAdmit.confidence,
          officialUrl: post.admitCardUrl || primaryUrl,
          postId: post.id,
          vacancies: post.vacancies > 0 ? post.vacancies : undefined,
        });
      } else if (relativeOffset !== null) {
        const admitIso = addDaysIso(parsedExam.date, -relativeOffset);
        register({
          id: `post_admit_${post.id}`,
          title: `${shortName} — Admit Card Expected`,
          shortTitle: `${board} Admit Card`,
          board,
          category: post.category,
          state: post.state,
          type: 'admit_card',
          date: admitIso,
          dateLabel: formatReadableDate(admitIso),
          stageLabel: post.admitCardDate,
          confidence: parsedExam.confidence,
          officialUrl: post.admitCardUrl || primaryUrl,
          postId: post.id,
          vacancies: post.vacancies > 0 ? post.vacancies : undefined,
        });
      }
    } else if (post.section === 'admit_card' && parseIsoDate(post.lastDate)) {
      // Live Admit Card post with an active deadline/exam window
      register({
        id: `post_admit_live_${post.id}`,
        title: post.title,
        shortTitle: `${board}: ${shortName}`,
        board,
        category: post.category,
        state: post.state,
        type: 'admit_card',
        date: post.lastDate,
        dateLabel: formatReadableDate(post.lastDate),
        stageLabel: post.admitCardDate || 'Admit Card Live',
        confidence: 'confirmed',
        officialUrl: post.admitCardUrl || primaryUrl,
        postId: post.id,
        vacancies: post.vacancies > 0 ? post.vacancies : undefined,
      });
    }

    // C. Application Form Closing Deadline milestone (for latest jobs & admissions)
    if (
      (post.section === 'latest_job' || post.section === 'admission') &&
      parseIsoDate(post.lastDate)
    ) {
      register({
        id: `post_deadline_${post.id}`,
        title: `${shortName} — Online Form Last Date`,
        shortTitle: `${board} Form Deadline`,
        board,
        category: post.category,
        state: post.state,
        type: 'application_deadline',
        date: post.lastDate,
        dateLabel: formatReadableDate(post.lastDate),
        stageLabel: 'Final Application Cutoff',
        confidence: 'confirmed',
        officialUrl: post.applyUrl || primaryUrl,
        postId: post.id,
        vacancies: post.vacancies > 0 ? post.vacancies : undefined,
      });
    }

    // D. Result / Answer Key milestone
    if (
      (post.section === 'result' || post.section === 'answer_key') &&
      parseIsoDate(post.lastDate)
    ) {
      register({
        id: `post_result_${post.id}`,
        title: post.title,
        shortTitle: `${board}: ${shortName}`,
        board,
        category: post.category,
        state: post.state,
        type: 'result_milestone',
        date: post.lastDate,
        dateLabel: formatReadableDate(post.lastDate),
        stageLabel: post.section === 'answer_key' ? 'Answer Key Objection Window' : 'Result & Scorecard Live',
        confidence: 'confirmed',
        officialUrl: post.notificationUrl || primaryUrl,
        postId: post.id,
        vacancies: post.vacancies > 0 ? post.vacancies : undefined,
      });
    }
  }

  return milestones.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const order: Record<CalendarMilestoneType, number> = {
      exam_date: 0,
      admit_card: 1,
      application_deadline: 2,
      result_milestone: 3,
    };
    return order[a.type] - order[b.type];
  });
}

/**
 * Checks whether a milestone falls on a specific YYYY-MM-DD day
 * (supporting both single-day and multi-day exam date ranges).
 */
export function milestoneOccursOnDay(milestone: CalendarMilestone, dayIso: string): boolean {
  if (milestone.date === dayIso) return true;
  if (milestone.endDate && dayIso >= milestone.date && dayIso <= milestone.endDate) {
    return true;
  }
  return false;
}

/**
 * Checks whether a milestone overlaps with a given (year, monthIndex).
 */
export function milestoneOccursInMonth(
  milestone: CalendarMilestone,
  year: number,
  monthIndex: number
): boolean {
  const monthStart = formatIsoDate(year, monthIndex, 1);
  const lastDayOfMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthEnd = formatIsoDate(year, monthIndex, lastDayOfMonth);
  const itemEnd = milestone.endDate || milestone.date;
  return milestone.date <= monthEnd && itemEnd >= monthStart;
}

export interface CalendarGridCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

/**
 * Generates a 35- or 42-cell Sunday-to-Saturday monthly calendar matrix.
 */
export function buildMonthGridCells(
  year: number,
  monthIndex: number,
  todayIso = getTodayIso()
): CalendarGridCell[] {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalSlots = firstDayOfWeek + daysInMonth <= 35 ? 35 : 42;

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const dayOffset = i - firstDayOfWeek + 1;
    const cellDate = new Date(year, monthIndex, dayOffset);
    const iso = formatIsoDate(
      cellDate.getFullYear(),
      cellDate.getMonth(),
      cellDate.getDate()
    );
    const dow = cellDate.getDay();
    cells.push({
      iso,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      isToday: iso === todayIso,
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return cells;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDateValue(iso: string): string {
  return iso.replace(/-/g, '');
}

/**
 * Generates a valid RFC 5545 iCalendar (.ics) file string for one or more milestones
 * so aspirants can import exam dates & admit card releases into Google, Apple, or Outlook Calendar.
 */
export function generateCalendarIcs(
  milestones: CalendarMilestone[],
  calendarName = 'Indian Stats Exam Schedule'
): string {
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Indian Stats//Exam Schedule Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const item of milestones) {
    const dtStart = toIcsDateValue(item.date);
    const exclusiveEnd = addDaysIso(item.endDate || item.date, 1);
    const dtEnd = toIcsDateValue(exclusiveEnd);
    const typeLabel =
      item.type === 'exam_date'
        ? 'Exam Date'
        : item.type === 'admit_card'
          ? 'Admit Card Release'
          : item.type === 'application_deadline'
            ? 'Application Deadline'
            : 'Result Milestone';

    const descParts = [
      `Board: ${item.board}`,
      `Milestone: ${typeLabel}`,
      `Stage: ${item.stageLabel}`,
      `Status: ${item.confidence === 'confirmed' ? 'Confirmed Schedule' : 'Tentative Schedule'}`,
      item.vacancies ? `Vacancies: ${item.vacancies.toLocaleString('en-IN')}` : '',
      item.officialUrl ? `Official Portal: ${item.officialUrl}` : '',
      item.notes ? item.notes : '',
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@indianstats.calendar`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`[${typeLabel}] ${item.title}`)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      item.officialUrl ? `URL:${item.officialUrl}` : '',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.filter(Boolean).join('\r\n');
}

export function triggerIcsDownload(
  milestones: CalendarMilestone[],
  filename: string,
  calendarName?: string
): void {
  const content = generateCalendarIcs(milestones, calendarName);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
