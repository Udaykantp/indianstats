import { SarkariPost } from '../types/portal';
import {
  ANNOTATION_COLOR_META,
  AnnotationDocKind,
  PostPdfAnnotations,
} from './pdfAnnotations';

/**
 * Minimal, zero-dependency PDF 1.4 generator for official Sarkari notification summaries.
 * Produces a valid single- or multi-page A4 PDF using standard Helvetica / Helvetica-Bold fonts.
 */

function toAsciiSafe(input: string): string {
  return (input || '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/[•·]/g, ' | ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfText(text: string): string {
  return toAsciiSafe(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toAsciiSafe(text);
  if (!clean) return ['-'];
  const rawWords = clean.split(' ');
  const words: string[] = [];
  for (const w of rawWords) {
    if (w.length <= maxChars) {
      words.push(w);
    } else {
      for (let i = 0; i < w.length; i += maxChars) {
        words.push(w.slice(i, i + maxChars));
      }
    }
  }
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PdfLine {
  text: string;
  font: 'F1' | 'F2';
  size: number;
  leading: number;
  indent?: number;
  color?: [number, number, number];
  ruleBelow?: boolean;
}

export interface SyllabusSubjectBlock {
  paper: string;
  marksOrWeight: string;
  topics: string[];
}

export interface SyllabusBrochureBlueprint {
  examPatternSummary: string;
  stages: string[];
  durationAndMarking: string;
  subjects: SyllabusSubjectBlock[];
  documentChecklist: string[];
}

const PRIVATE_OR_LOCAL_PREVIEW_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/i;

export function getSyllabusBrochureBlueprint(post: SarkariPost): SyllabusBrochureBlueprint {
  switch (post.category) {
    case 'UPSC':
      return {
        examPatternSummary:
          'Three-stage national selection cycle: Objective Preliminary Exam (screening), Descriptive Mains Examination, and Personality Test (Interview).',
        stages: [
          'Stage 1: Preliminary Exam (Objective MCQ — General Studies & CSAT)',
          'Stage 2: Written Mains Examination (Descriptive Papers & Essay)',
          'Stage 3: Personality Test / Board Interview & Document Verification',
        ],
        durationAndMarking:
          '2 Hours per Objective Paper · 1/3rd negative marking in Prelims · Merit based on Mains + Interview',
        subjects: [
          {
            paper: 'General Studies & Current Affairs',
            marksOrWeight: '200 Marks (Prelims)',
            topics: [
              'Indian History, National Movement & Cultural Heritage',
              'Indian Polity, Constitution, Governance & Public Policy',
              'Indian & World Geography, Environment & Ecology',
              'Economic Development, Union Budget & Science-Tech Updates',
            ],
          },
          {
            paper: 'Aptitude / CSAT & Quantitative Comprehension',
            marksOrWeight: '200 Marks (Qualifying 33%)',
            topics: [
              'Reading Comprehension & Analytical Reasoning',
              'Logical Deduction, Decision Making & Problem Solving',
              'Basic Numeracy & Data Interpretation (Class X level)',
            ],
          },
          {
            paper: 'Descriptive Mains & Essay Module',
            marksOrWeight: 'Merit Determining',
            topics: [
              'Structured Essay Writing & Ethical Case Studies',
              'Indian Society, International Relations & Internal Security',
              'Optional Subject / Technical Paper (as per notice)',
            ],
          },
        ],
        documentChecklist: [
          'Official Advertisement PDF & Syllabus Annexure',
          'Educational Degree / Final Year Marksheet',
          'Category / EWS / PwBD Certificate in Central Format',
        ],
      };

    case 'SSC':
      return {
        examPatternSummary:
          'Computer Based Examination (Tier I & Tier II) with normalized scoring across shifts, followed by Skill / Typing Test where applicable.',
        stages: [
          'Tier I: Objective Computer Based Test (CBT — 100 Questions)',
          'Tier II: Paper I Mathematical, Reasoning, English, GA & Computer Module',
          'Tier III / Skill Test: Data Entry Speed Test (DEST) / Document Verification',
        ],
        durationAndMarking:
          '60 Minutes (Tier I) · +2 Marks per right answer, -0.50 negative marking (Tier I)',
        subjects: [
          {
            paper: 'General Intelligence & Reasoning',
            marksOrWeight: '25 Qs / 50 Marks',
            topics: [
              'Analogies, Series, Coding-Decoding & Syllogism',
              'Venn Diagrams, Blood Relations & Seating Arrangement',
              'Non-Verbal Paper Folding, Mirror Images & Embedded Figures',
            ],
          },
          {
            paper: 'Quantitative Aptitude',
            marksOrWeight: '25 Qs / 50 Marks',
            topics: [
              'Percentage, Ratio, Profit-Loss, SI/CI & Time-Work',
              'Algebra, Geometry, Mensuration & Trigonometry',
              'Charts, Tables & Bar-Graph Data Interpretation',
            ],
          },
          {
            paper: 'English Comprehension & General Awareness',
            marksOrWeight: '50 Qs / 100 Marks',
            topics: [
              'Error Spotting, Cloze Passage, Active/Passive & Idioms',
              'Static GK, Indian Polity, History, General Science & Current Events',
              'Computer Basics: OS, Networking, MS Office & Cyber Safety (Tier II)',
            ],
          },
        ],
        documentChecklist: [
          'SSC OTR Registration Number & Official Advt Brochure',
          'Matriculation / 12th / Graduation Certificate',
          'Live Photograph & Signature as per SSC Specifications',
        ],
      };

    case 'Banking':
      return {
        examPatternSummary:
          'Online Objective Preliminary Exam with sectional timing, followed by Mains Objective + Descriptive Test and Interview / Language Proficiency Test.',
        stages: [
          'Phase I: Preliminary Online CBT (Sectional Timing — 60 Minutes)',
          'Phase II: Mains Examination (Objective + Descriptive Letter/Essay)',
          'Phase III: Interview / Local Language Proficiency Verification',
        ],
        durationAndMarking:
          '20 Min per Section (Prelims) · 0.25 negative marking for each wrong objective answer',
        subjects: [
          {
            paper: 'Reasoning Ability & Computer Aptitude',
            marksOrWeight: '35 Qs (Prelims) / High Weight (Mains)',
            topics: [
              'Puzzles, Floor/Box Seating Arrangements & Inequalities',
              'Syllogism, Input-Output, Coding & Critical Reasoning',
              'Direction Sense, Order-Ranking & Data Sufficiency',
            ],
          },
          {
            paper: 'Quantitative Aptitude & Data Analysis',
            marksOrWeight: '35 Qs (Prelims)',
            topics: [
              'Simplification, Approximation, Quadratic Equations & Number Series',
              'Caselet DI, Pie Charts, Bar Graphs & Arithmetic Word Problems',
              'Probability, Permutation-Combination & Mensuration',
            ],
          },
          {
            paper: 'English Language & Financial / Banking Awareness',
            marksOrWeight: '30 Qs (Prelims) + GA in Mains',
            topics: [
              'Reading Comprehension, Para Jumbles & Error Detection',
              'RBI Monetary Policy, Banking Terminology & Financial Inclusion',
              'Last 6 Months Economy, Union Budget & Static Banking GK',
            ],
          },
        ],
        documentChecklist: [
          'Official Bank Recruitment Brochure & Eligibility Annexure',
          'Graduation Degree & Percentage Calculation Proof',
          'Handwritten Declaration & Left Thumb Impression Scan',
        ],
      };

    case 'Railway':
      return {
        examPatternSummary:
          'Multi-stage Computer Based Test (CBT-1 & CBT-2) conducted by Railway Recruitment Boards (RRBs), followed by CBAT/Skill Test and Medical Fitness.',
        stages: [
          'Stage 1: CBT-1 Screening Test (90 Minutes, 100 Questions)',
          'Stage 2: CBT-2 Merit Examination (90 Minutes, 120 Questions)',
          'Stage 3: Typing / Aptitude Test (Post-specific) + DV & Railway Medical',
        ],
        durationAndMarking:
          '90 Minutes · 1 Mark per question · 1/3rd negative marking per incorrect response',
        subjects: [
          {
            paper: 'Mathematics & Numerical Ability',
            marksOrWeight: '30–35 Marks',
            topics: [
              'Number System, BODMAS, Decimals, LCM/HCF & Percentages',
              'Time & Distance, Trains, Mensuration & Elementary Algebra',
              'Geometry, Trigonometry & Elementary Statistics',
            ],
          },
          {
            paper: 'General Intelligence & Reasoning',
            marksOrWeight: '30–35 Marks',
            topics: [
              'Alphabetical/Number Series, Coding & Mathematical Operations',
              'Relationships, Syllogism, Jumbling & Venn Diagrams',
              'Statement-Conclusion, Analytical Reasoning & Classification',
            ],
          },
          {
            paper: 'General Awareness & General Science',
            marksOrWeight: '40–50 Marks',
            topics: [
              'NCERT Physics, Chemistry & Life Sciences (up to Class X)',
              'Indian Railways, Transport Systems, Polity & Geography',
              'National/International Current Affairs & Sports',
            ],
          },
        ],
        documentChecklist: [
          'RRB CEN Official Notification PDF & Post Preference Table',
          'ITI / Diploma / Graduation Certificate (as required)',
          'Railway Vision Standard & Medical Fitness Guidelines',
        ],
      };

    case 'Teaching':
      return {
        examPatternSummary:
          'Written / OMR or CBT eligibility & recruitment test focused on Child Development, Pedagogy, Language Proficiency, and Subject-Specific Mastery.',
        stages: [
          'Stage 1: Written / OMR Objective Examination (Paper I / Paper II)',
          'Stage 2: Subject Knowledge & Teaching Methodology Assessment',
          'Stage 3: Merit List, Interview / Demo Teaching (if applicable) & DV',
        ],
        durationAndMarking:
          '150 Minutes · Objective Multiple-Choice Questions · Refer board notice for negative marking',
        subjects: [
          {
            paper: 'Child Development & Pedagogy',
            marksOrWeight: '30 Marks',
            topics: [
              'Stages of Learning, Inclusive Education & NEP 2020 Framework',
              'Classroom Assessment, Motivation & Teaching-Learning Methods',
              'Addressing Diverse Learners & Special Needs Pedagogy',
            ],
          },
          {
            paper: 'Language I & Language II (Hindi / English / Regional)',
            marksOrWeight: '60 Marks',
            topics: [
              'Unseen Prose & Poetry Comprehension',
              'Grammar, Vocabulary & Language Acquisition Pedagogy',
            ],
          },
          {
            paper: 'Core Subject Discipline (Maths / Science / Social Studies / EVS)',
            marksOrWeight: '60 Marks',
            topics: [
              'NCERT Curriculum Concepts aligned to Target Grade Level',
              'Subject Pedagogical Issues & Applied Problem Solving',
            ],
          },
        ],
        documentChecklist: [
          'Official Exam Information Bulletin & Syllabus PDF',
          'B.Ed / D.El.Ed / CTET / State TET Qualifying Certificate',
          'Subject Combination & Marks Percentage Verification',
        ],
      };

    case 'Police':
    case 'Defence':
      return {
        examPatternSummary:
          'Written Examination followed by Physical Standard Test (PST), Physical Efficiency Test (PET), SSB/Interview (for Officer entries), and Medical Exam.',
        stages: [
          'Stage 1: Written OMR / CBT Examination',
          'Stage 2: Physical Standard & Efficiency Test (PST / PET) or SSB Interview',
          'Stage 3: Document Verification & Detailed Medical Examination (DME)',
        ],
        durationAndMarking:
          '2–2.5 Hours · Objective Written Paper · Physical & Medical Standards strictly enforced',
        subjects: [
          {
            paper: 'General Knowledge, Polity & Defence/Law Awareness',
            marksOrWeight: 'Core Section',
            topics: [
              'Indian Constitution, History, Geography & Current Affairs',
              'General Science, Defence Exercises & State-Specific GK',
            ],
          },
          {
            paper: 'Numerical Ability & Mental Aptitude',
            marksOrWeight: 'Core Section',
            topics: [
              'Arithmetic, Ratio, Averages, Mensuration & Time-Speed',
              'Logical Reasoning, Spatial Visualization & Situational Judgement',
            ],
          },
          {
            paper: 'General Hindi / English & Physical Standards',
            marksOrWeight: 'Qualifying + Merit',
            topics: [
              'Grammar, Comprehension, Vocabulary & Precise Usage',
              'Height, Chest, Running Endurance & Vision Standards (per brochure)',
            ],
          },
        ],
        documentChecklist: [
          'Official Recruitment Brochure with Physical Standard Chart',
          'Domicile, NCC (if applicable) & Educational Certificates',
          'Original Photo ID & Admit Card for Written + PET Stages',
        ],
      };

    default:
      return {
        examPatternSummary:
          'Structured multi-stage recruitment / entrance examination covering General Studies, Quantitative & Analytical Aptitude, and Domain-Specific Knowledge.',
        stages: [
          'Stage 1: Written / Computer Based Test (Objective Screening or Merit)',
          'Stage 2: Domain / Technical Paper or Mains Examination (as notified)',
          'Stage 3: Document Verification, Trade/Skill Test or Interview',
        ],
        durationAndMarking:
          'As per Official Board Brochure · Check section-wise weightage and negative marking rules',
        subjects: [
          {
            paper: 'Core Domain / Subject Knowledge',
            marksOrWeight: 'Primary Weightage',
            topics: [
              `Foundational & Applied ${post.category} Syllabus Topics`,
              'Standard National Curriculum / Technical Reference Units',
              'Case-Based & Practical Application Questions',
            ],
          },
          {
            paper: 'General Awareness & Current Affairs',
            marksOrWeight: 'Supporting Section',
            topics: [
              'National & State-Level Policies, Economy & Geography',
              'Indian Constitution, General Science & Recent Developments',
            ],
          },
          {
            paper: 'Quantitative Aptitude, Reasoning & Language',
            marksOrWeight: 'Supporting Section',
            topics: [
              'Logical Reasoning, Data Interpretation & Numerical Problem Solving',
              'English / Hindi Comprehension & Official Communication',
            ],
          },
        ],
        documentChecklist: [
          'Official Notification Advertisement & Detailed Syllabus PDF',
          `Minimum Qualification Proof (${post.qualification})`,
          'Age Proof, Photo ID & Applicable Reservation Certificates',
        ],
      };
  }
}

export function detectSyllabusDocumentUrl(post: SarkariPost): string {
  if (Array.isArray(post.importantLinks)) {
    for (const item of post.importantLinks) {
      const label = (item.label || '').toLowerCase();
      const url = sanitizePreviewHttpsUrl(item.url || '');
      if (!url) continue;
      if (/(syllabus|brochure|scheme|pattern|curriculum|prospectus|information bulletin)/i.test(label)) {
        return url;
      }
      if (/syllabus|brochure|bulletin/i.test(url)) {
        return url;
      }
    }
  }
  if (post.section === 'syllabus') {
    return sanitizePreviewHttpsUrl(post.notificationUrl || post.applyUrl || post.officialWebsite);
  }
  return sanitizePreviewHttpsUrl(post.notificationUrl || post.officialWebsite || post.applyUrl);
}

function assemblePdfFromLines(lines: PdfLine[], emptyFallbackText: string): Blob {
  // Paginate lines onto A4 (595 x 842 pt)
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 48;
  const topY = pageHeight - 54;
  const bottomY = 54;

  const pages: string[] = [];
  let commands: string[] = [];
  let cursorY = topY;

  const flushPage = () => {
    if (commands.length > 0) {
      pages.push(commands.join('\n'));
      commands = [];
    }
    cursorY = topY;
  };

  for (const line of lines) {
    if (cursorY - line.leading < bottomY) {
      flushPage();
    }
    cursorY -= line.leading;
    const [r, g, b] = line.color || [0.1, 0.1, 0.1];
    const x = marginX + (line.indent || 0);
    commands.push(
      `BT /${line.font} ${line.size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x} ${cursorY.toFixed(1)} Td (${escapePdfText(line.text)}) Tj ET`
    );
    if (line.ruleBelow) {
      const ruleY = cursorY - 6;
      commands.push(
        `0.85 0.84 0.82 RG 0.75 w ${marginX} ${ruleY.toFixed(1)} m ${pageWidth - marginX} ${ruleY.toFixed(1)} l S`
      );
      cursorY -= 8;
    }
  }
  flushPage();

  if (pages.length === 0) {
    pages.push(`BT /F1 11 Tf 48 780 Td (${escapePdfText(emptyFallbackText)}) Tj ET`);
  }

  // Assemble PDF 1.4 objects
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(''); // placeholder for obj 2 (Pages)
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  let nextObjNum = 5;
  for (const stream of pages) {
    const pageNum = nextObjNum++;
    const contentNum = nextObjNum++;
    pageObjNums.push(pageNum);

    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

function appendAnnotationPdfLines(
  lines: PdfLine[],
  docKind: AnnotationDocKind,
  annotations?: PostPdfAnnotations
): void {
  if (!annotations) return;
  const highlights = annotations.textHighlights.filter((h) => h.docKind === docKind);
  const pins = annotations.pinnedNotes.filter((p) => p.docKind === docKind);
  const areas = annotations.areaHighlights.filter((a) => a.docKind === docKind);
  if (highlights.length === 0 && pins.length === 0 && areas.length === 0) return;

  lines.push({
    text: '5. CANDIDATE MARKED INSTRUCTIONS & NOTES',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  highlights.forEach((h, idx) => {
    const tag = ANNOTATION_COLOR_META[h.color].label;
    const entry = `${idx + 1}. [${tag}] "${h.quote}"${h.note ? ` — Note: ${h.note}` : ''}`;
    for (const hLine of wrapText(entry, 82)) {
      lines.push({
        text: hLine,
        font: 'F1',
        size: 9.5,
        leading: 13.5,
        indent: 6,
        color: [0.16, 0.16, 0.16],
      });
    }
  });

  pins.forEach((p, idx) => {
    const tag = ANNOTATION_COLOR_META[p.color].label;
    const entry = `Pin ${idx + 1} [${tag}]: ${p.text || 'Marked instruction'}`;
    for (const pLine of wrapText(entry, 82)) {
      lines.push({
        text: pLine,
        font: 'F1',
        size: 9.5,
        leading: 13.5,
        indent: 6,
        color: [0.12, 0.3, 0.28],
      });
    }
  });

  areas.forEach((a, idx) => {
    if (!a.note.trim()) return;
    const tag = ANNOTATION_COLOR_META[a.color].label;
    const entry = `Marked Region ${idx + 1} [${tag}]: ${a.note}`;
    for (const aLine of wrapText(entry, 82)) {
      lines.push({
        text: aLine,
        font: 'F1',
        size: 9.5,
        leading: 13.5,
        indent: 6,
        color: [0.16, 0.16, 0.16],
      });
    }
  });
}

export function buildNotificationPdfBlob(
  post: SarkariPost,
  annotations?: PostPdfAnnotations
): Blob {
  const lines: PdfLine[] = [];

  // Institutional header
  lines.push({
    text: 'INDIAN STATS — OFFICIAL NOTIFICATION SUMMARY',
    font: 'F2',
    size: 9,
    leading: 14,
    color: [0.545, 0.118, 0.141], // #8B1E24
  });

  for (const titleLine of wrapText(post.title, 66)) {
    lines.push({
      text: titleLine,
      font: 'F2',
      size: 14,
      leading: 19,
      color: [0.09, 0.09, 0.09],
    });
  }

  lines.push({
    text: toAsciiSafe(`${post.organization}  |  ${post.category}  |  ${post.state}`),
    font: 'F1',
    size: 10,
    leading: 18,
    color: [0.35, 0.35, 0.35],
    ruleBelow: true,
  });

  // Overview section
  lines.push({
    text: '1. NOTIFICATION OVERVIEW',
    font: 'F2',
    size: 11,
    leading: 20,
    color: [0.545, 0.118, 0.141],
  });

  for (const sLine of wrapText(post.summary || 'Refer to the official recruitment advertisement.', 86)) {
    lines.push({
      text: sLine,
      font: 'F1',
      size: 10,
      leading: 14,
      color: [0.15, 0.15, 0.15],
    });
  }

  // Key specifications
  lines.push({
    text: '2. KEY RECRUITMENT DETAILS & ELIGIBILITY',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  const rows: [string, string][] = [
    ['Recruiting Board', post.organization],
    [
      'Total Vacancies',
      post.vacancies > 0
        ? `${post.vacancies.toLocaleString('en-IN')} Posts`
        : 'Eligibility / Exam Notice',
    ],
    ['Qualification', post.qualification],
    ['Age Limit', post.ageLimit || 'As per official notification'],
    ['Application Fee', post.applicationFee || 'Refer official portal'],
    ['State / Region', post.state],
  ];

  for (const [label, val] of rows) {
    const wrappedVal = wrapText(val, 60);
    wrappedVal.forEach((vLine, idx) => {
      lines.push({
        text: idx === 0 ? `${label.padEnd(22, ' ')}: ${vLine}` : `${' '.repeat(24)}${vLine}`,
        font: idx === 0 ? 'F1' : 'F1',
        size: 9.5,
        leading: 14,
        indent: 6,
        color: [0.12, 0.12, 0.12],
      });
    });
  }

  // Important Dates
  lines.push({
    text: '3. IMPORTANT DATES & SCHEDULE',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  const dates: [string, string][] = [
    ['Application Begin', post.startDate || 'Notified on portal'],
    ['Last Date to Apply', post.lastDate || 'Check official notice'],
    ['Exam Date', post.examDate || 'To be notified'],
    ['Admit Card Release', post.admitCardDate || 'Before examination'],
  ];

  for (const [label, val] of dates) {
    lines.push({
      text: `${label.padEnd(22, ' ')}: ${toAsciiSafe(val)}`,
      font: 'F1',
      size: 9.5,
      leading: 14,
      indent: 6,
      color: [0.12, 0.12, 0.12],
    });
  }

  // Official Links
  lines.push({
    text: '4. VERIFIED OFFICIAL PORTAL LINKS',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  const links: [string, string][] = [
    ['Apply / Action Link', post.applyUrl],
    ['Notification Source', post.notificationUrl || post.officialWebsite || post.applyUrl],
    ['Admit Card Link', post.admitCardUrl || 'Available on official portal'],
    ['Official Website', post.officialWebsite || post.applyUrl],
  ];

  for (const [label, val] of links) {
    for (const lLine of wrapText(`${label}: ${val}`, 84)) {
      lines.push({
        text: lLine,
        font: 'F1',
        size: 9.5,
        leading: 14,
        indent: 6,
        color: [0.1, 0.25, 0.55],
      });
    }
  }

  appendAnnotationPdfLines(lines, 'notification', annotations);

  // Footer disclaimer (wrapped to stay inside A4 margins)
  const disclaimerLines = wrapText(
    'Verification Disclaimer: Always cross-check dates, fee waivers, and eligibility rules on the official government website before submitting your application.',
    88
  );
  disclaimerLines.forEach((dLine, idx) => {
    lines.push({
      text: dLine,
      font: 'F1',
      size: 8.5,
      leading: idx === 0 ? 22 : 12,
      color: [0.42, 0.42, 0.42],
    });
  });

  return assemblePdfFromLines(lines, 'Official Notification Summary');
}

export function buildSyllabusBrochurePdfBlob(
  post: SarkariPost,
  annotations?: PostPdfAnnotations
): Blob {
  const blueprint = getSyllabusBrochureBlueprint(post);
  const lines: PdfLine[] = [];

  lines.push({
    text: 'INDIAN STATS — OFFICIAL SYLLABUS & EXAM PATTERN BROCHURE',
    font: 'F2',
    size: 9,
    leading: 14,
    color: [0.545, 0.118, 0.141],
  });

  for (const titleLine of wrapText(post.title, 66)) {
    lines.push({
      text: titleLine,
      font: 'F2',
      size: 14,
      leading: 19,
      color: [0.09, 0.09, 0.09],
    });
  }

  lines.push({
    text: toAsciiSafe(`${post.organization}  |  ${post.category}  |  Qualification: ${post.qualification}`),
    font: 'F1',
    size: 10,
    leading: 18,
    color: [0.35, 0.35, 0.35],
    ruleBelow: true,
  });

  lines.push({
    text: '1. SELECTION STAGES & EXAM PATTERN',
    font: 'F2',
    size: 11,
    leading: 20,
    color: [0.545, 0.118, 0.141],
  });

  for (const pLine of wrapText(blueprint.examPatternSummary, 86)) {
    lines.push({
      text: pLine,
      font: 'F1',
      size: 9.5,
      leading: 14,
      color: [0.15, 0.15, 0.15],
    });
  }

  for (const stage of blueprint.stages) {
    for (const sLine of wrapText(`- ${stage}`, 82)) {
      lines.push({
        text: sLine,
        font: 'F1',
        size: 9.5,
        leading: 14,
        indent: 8,
        color: [0.12, 0.12, 0.12],
      });
    }
  }

  lines.push({
    text: '2. MARKING SCHEME & EXAM SCHEDULE',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  const scheduleRows: [string, string][] = [
    ['Duration & Marking', blueprint.durationAndMarking],
    ['Expected Exam Date', post.examDate || 'To be notified'],
    ['Qualification', post.qualification],
    ['Age Limit', post.ageLimit || 'As per official brochure'],
  ];

  for (const [label, val] of scheduleRows) {
    const wrappedVal = wrapText(val, 60);
    wrappedVal.forEach((vLine, idx) => {
      lines.push({
        text: idx === 0 ? `${label.padEnd(22, ' ')}: ${vLine}` : `${' '.repeat(24)}${vLine}`,
        font: 'F1',
        size: 9.5,
        leading: 14,
        indent: 6,
        color: [0.12, 0.12, 0.12],
      });
    });
  }

  lines.push({
    text: '3. SUBJECT-WISE SYLLABUS BREAKDOWN',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  for (const subj of blueprint.subjects) {
    lines.push({
      text: toAsciiSafe(`${subj.paper} (${subj.marksOrWeight})`),
      font: 'F2',
      size: 10,
      leading: 18,
      indent: 4,
      color: [0.1, 0.1, 0.1],
    });
    for (const topic of subj.topics) {
      for (const tLine of wrapText(`* ${topic}`, 82)) {
        lines.push({
          text: tLine,
          font: 'F1',
          size: 9.5,
          leading: 13.5,
          indent: 12,
          color: [0.2, 0.2, 0.2],
        });
      }
    }
  }

  lines.push({
    text: '4. OFFICIAL SYLLABUS & BROCHURE SOURCE',
    font: 'F2',
    size: 11,
    leading: 24,
    color: [0.545, 0.118, 0.141],
  });

  const syllabusUrl = detectSyllabusDocumentUrl(post);
  const refLinks: [string, string][] = [
    ['Syllabus / Notice URL', syllabusUrl || post.officialWebsite || post.applyUrl],
    ['Official Board Portal', post.officialWebsite || post.applyUrl],
  ];

  for (const [label, val] of refLinks) {
    for (const lLine of wrapText(`${label}: ${val}`, 84)) {
      lines.push({
        text: lLine,
        font: 'F1',
        size: 9.5,
        leading: 14,
        indent: 6,
        color: [0.1, 0.25, 0.55],
      });
    }
  }

  appendAnnotationPdfLines(lines, 'syllabus', annotations);

  const disclaimerLines = wrapText(
    'Candidate Advisory: Verify paper-specific topic updates, negative marking amendments, and post-specific syllabus annexures on the official board website.',
    88
  );
  disclaimerLines.forEach((dLine, idx) => {
    lines.push({
      text: dLine,
      font: 'F1',
      size: 8.5,
      leading: idx === 0 ? 22 : 12,
      color: [0.42, 0.42, 0.42],
    });
  });

  return assemblePdfFromLines(lines, 'Official Syllabus & Exam Pattern Brochure');
}

export function isDirectPdfUrl(url: string): boolean {
  const safe = sanitizePreviewHttpsUrl(url);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return /\.pdf$/i.test(parsed.pathname) || /[?&](file|doc|pdf)=[^&]*\.pdf/i.test(parsed.search);
  } catch {
    return false;
  }
}

export function sanitizePreviewHttpsUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!/^https:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || !hostname.includes('.') || PRIVATE_OR_LOCAL_PREVIEW_HOST.test(hostname)) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}
