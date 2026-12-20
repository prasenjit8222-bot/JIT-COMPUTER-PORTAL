import { Course } from '../types';

export interface SyllabusSubItem {
  label: string;
  en: string;
  bn: string;
}

export interface SyllabusModuleItem {
  id: string;
  titleEn: string;
  titleBn: string;
  detailEn?: string;
  detailBn?: string;
  subItems?: SyllabusSubItem[];
}

export const ADCA_DESCRIPTION =
  'Comprehensive 1-year diploma covering School Syllabus, Computer Fundamentals, Windows & Linux OS, Advanced MS Office, Internet & Cyber Security, Web Page Design, AI Basics, Photo & Video Editing, and Cartoon Video Making.';

export const ADCA_SYLLABUS_MODULES: SyllabusModuleItem[] = [
  {
    id: 'adca-m1',
    titleEn: 'School Syllabus',
    titleBn: 'স্কুল সিলেবাস',
  },
  {
    id: 'adca-m2',
    titleEn: 'Computer Fundamentals',
    titleBn: 'কম্পিউটার পরিচিতি',
    detailEn:
      'Detailed understanding of Computer Hardware, Software, Memory, and Input-Output Devices.',
    detailBn:
      'কম্পিউটার হার্ডওয়্যার, সফটওয়্যার, মেমোরি এবং ইনপুট-আউটপুট ডিভাইস সম্পর্কে বিস্তারিত ধারণা।',
  },
  {
    id: 'adca-m3',
    titleEn: 'Operating Systems (Windows & Linux)',
    titleBn: 'অপারেটিং সিস্টেম',
    detailEn:
      'Using Windows & Linux OS, File & Folder Management, and Control Panel Settings.',
    detailBn:
      'Windows এবং Linux অপারেটিং সিস্টেমের ব্যবহার, ফাইল ও ফোল্ডার ম্যানেজমেন্ট এবং কন্ট্রোল প্যানেল সেটিংস।',
  },
  {
    id: 'adca-m4',
    titleEn: 'Advanced MS Office',
    titleBn: 'অ্যাডভান্সড এমএস অফিস',
    subItems: [
      {
        label: 'MS Word',
        en: 'Professional documents, Letters, CV/Resume, Mail Merge & Table Formatting.',
        bn: 'প্রফেশনাল ডকুমেন্ট তৈরি, লেটার, সিভি, মেল মার্জ এবং টেবিল ফরম্যাটিং।',
      },
      {
        label: 'MS Excel',
        en: 'Data Entry, Advanced Formulas & Functions (VLOOKUP, HLOOKUP, IF, Pivot Table), Charts & Data Analysis.',
        bn: 'ডেটা এন্ট্রি, অ্যাডভান্সড ফর্মুলা ও ফাংশন, চার্ট তৈরি এবং ডেটা অ্যানালাইসিস।',
      },
      {
        label: 'MS PowerPoint',
        en: 'Animations, Transitions & Professional Presentation Slides.',
        bn: 'অ্যানিমেশন, ট্রানজিশন এবং প্রফেশনাল প্রেজেন্টেশন স্লাইড তৈরি।',
      },
    ],
  },
  {
    id: 'adca-m5',
    titleEn: 'Internet & Cyber Security',
    titleBn: 'ইন্টারনেট ও সাইবার সিকিউরিটি',
    detailEn:
      'Email usage, Cloud Storage (Google Drive), Online Form Fill-up & Basic Cyber Safety.',
    detailBn:
      'ইমেইল ব্যবহার, ক্লাউড স্টোরেজ (Google Drive), অনলাইন ফর্ম ফিলাপ এবং প্রাথমিক সাইবার নিরাপত্তা।',
  },
  {
    id: 'adca-m6',
    titleEn: 'Web Page Design',
    titleBn: 'ওয়েব পেজ ডিজাইন',
  },
  {
    id: 'adca-m7',
    titleEn: 'AI Basic Knowledge',
    titleBn: 'এআই (AI) বেসিক নলেজ',
  },
  {
    id: 'adca-m8',
    titleEn: 'Photo & Video Editing',
    titleBn: 'ফটো এবং ভিডিও এডিটিং',
  },
  {
    id: 'adca-m9',
    titleEn: 'Cartoon Video Making (Basic)',
    titleBn: 'কার্টুন ভিডিও মেকিং (বেসিক)',
  },
];

export const ADCA_SYLLABUS_LINES: string[] = [
  'School Syllabus / স্কুল সিলেবাস',
  'Computer Fundamentals / কম্পিউটার পরিচিতি: Detailed understanding of Computer Hardware, Software, Memory, and Input-Output Devices (কম্পিউটার হার্ডওয়্যার, সফটওয়্যার, মেমোরি এবং ইনপুট-আউটপুট ডিভাইস সম্পর্কে বিস্তারিত ধারণা।)',
  'Operating Systems (Windows & Linux) / অপারেটিং সিস্টেম: Using Windows & Linux OS, File & Folder Management, and Control Panel Settings (Windows এবং Linux অপারেটিং সিস্টেমের ব্যবহার, ফাইল ও ফোল্ডার ম্যানেজমেন্ট এবং কন্ট্রোল প্যানেল সেটিংস।)',
  'Advanced MS Office / অ্যাডভান্সড এমএস অফিস: MS Word (Documents, Letters, CV/Resume, Mail Merge & Table Formatting), MS Excel (Data Entry, VLOOKUP, HLOOKUP, IF, Pivot Table, Charts & Data Analysis), MS PowerPoint (Animations, Transitions & Presentation Slides)',
  'Internet & Cyber Security / ইন্টারনেট ও সাইবার সিকিউরিটি: Email usage, Cloud Storage (Google Drive), Online Form Fill-up & Basic Cyber Safety (ইমেইল ব্যবহার, ক্লাউড স্টোরেজ, অনলাইন ফর্ম ফিলাপ এবং প্রাথমিক সাইবার নিরাপত্তা।)',
  'Web Page Design / ওয়েব পেজ ডিজাইন',
  'AI Basic Knowledge / এআই (AI) বেসিক নলেজ',
  'Photo & Video Editing / ফটো এবং ভিডিও এডিটিং',
  'Cartoon Video Making (Basic) / কার্টুন ভিডিও মেকিং (বেসিক)',
];

/**
 * Detects the untouched legacy 6-module default ADCA syllabus so existing Firestore
 * records automatically display the new 9 bilingual modules WITHOUT silently rewriting Firestore on load.
 */
export function isLegacyDefaultAdcaSyllabus(course: Pick<Course, 'id' | 'code' | 'syllabus'>): boolean {
  const isAdca = course.id === 'course-adca' || course.code.trim().toUpperCase() === 'ADCA';
  if (!isAdca) return false;
  if (!Array.isArray(course.syllabus) || course.syllabus.length === 0) return true;
  if (course.syllabus.length !== 6) return false;
  const joined = course.syllabus.join(' ').toLowerCase();
  return (
    joined.includes('tally prime') &&
    joined.includes('photoshop') &&
    joined.includes('live capstone project')
  );
}

export function isNewDefaultAdcaSyllabus(course: Pick<Course, 'id' | 'code' | 'syllabus'>): boolean {
  const isAdca = course.id === 'course-adca' || course.code.trim().toUpperCase() === 'ADCA';
  if (!isAdca) return false;
  if (!Array.isArray(course.syllabus) || course.syllabus.length !== 9) return false;
  const first = (course.syllabus[0] || '').toLowerCase();
  const last = (course.syllabus[8] || '').toLowerCase();
  return first.includes('school syllabus') && last.includes('cartoon video making');
}

export function getEffectiveCourseForDisplay(course: Course): Course {
  if (isLegacyDefaultAdcaSyllabus(course)) {
    return {
      ...course,
      description: ADCA_DESCRIPTION,
      syllabus: ADCA_SYLLABUS_LINES,
    };
  }
  return course;
}

export function getCourseSyllabusModules(course: Course): SyllabusModuleItem[] {
  if (isLegacyDefaultAdcaSyllabus(course) || isNewDefaultAdcaSyllabus(course)) {
    return ADCA_SYLLABUS_MODULES;
  }

  return (course.syllabus || []).map((rawLine, idx) => {
    const clean = rawLine.trim();
    return {
      id: `${course.id}-mod-${idx + 1}`,
      titleEn: clean,
      titleBn: '',
    };
  });
}

export function computeSyllabusProgress(
  course: Course,
  completedIds?: string[]
): { completed: number; total: number; percentage: number } {
  const modules = getCourseSyllabusModules(course);
  const total = modules.length;
  if (total === 0) return { completed: 0, total: 0, percentage: 0 };
  const completedSet = new Set(Array.isArray(completedIds) ? completedIds : []);
  const completed = modules.filter((m) => completedSet.has(m.id)).length;
  const percentage = Math.round((completed / total) * 100);
  return { completed, total, percentage };
}
