import { ExamQuestion, QuizCategory, QuizLanguage } from '../types';

interface RawQuizItem {
  id: string;
  category: QuizCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

const RECENT_IDS_STORAGE_KEY = 'jit_recent_quiz_ids_v1';

const ENGLISH_QUIZ_BANK: RawQuizItem[] = [
  // Basic Computer (8)
  {
    id: 'en-bc-1',
    category: 'Basic Computer',
    question: 'Which part of a computer is called the brain of the computer?',
    options: ['RAM', 'CPU', 'Hard Disk', 'Monitor'],
    correctIndex: 1,
  },
  {
    id: 'en-bc-2',
    category: 'Basic Computer',
    question: 'Which type of memory is volatile and loses data when power turns off?',
    options: ['ROM', 'SSD', 'RAM', 'Pen Drive'],
    correctIndex: 2,
  },
  {
    id: 'en-bc-3',
    category: 'Basic Computer',
    question: 'How many bits make 1 byte?',
    options: ['4 bits', '8 bits', '16 bits', '32 bits'],
    correctIndex: 1,
  },
  {
    id: 'en-bc-4',
    category: 'Basic Computer',
    question: 'Which of the following is an input device?',
    options: ['Printer', 'Speaker', 'Scanner', 'Projector'],
    correctIndex: 2,
  },
  {
    id: 'en-bc-5',
    category: 'Basic Computer',
    question: 'What does "URL" stand for in web browsing?',
    options: [
      'Uniform Resource Locator',
      'Universal Record Link',
      'Unique Reference List',
      'User Routing Line',
    ],
    correctIndex: 0,
  },
  {
    id: 'en-bc-6',
    category: 'Basic Computer',
    question: 'Which shortcut key permanently deletes a file without sending it to Recycle Bin?',
    options: ['Ctrl + D', 'Shift + Delete', 'Alt + Delete', 'Ctrl + Backspace'],
    correctIndex: 1,
  },
  {
    id: 'en-bc-7',
    category: 'Basic Computer',
    question: 'What is the full form of PDF?',
    options: [
      'Printable Data File',
      'Portable Document Format',
      'Personal Digital Folder',
      'Public Document Form',
    ],
    correctIndex: 1,
  },
  {
    id: 'en-bc-8',
    category: 'Basic Computer',
    question: 'Which software protects a computer from viruses and malware?',
    options: ['Compiler', 'Antivirus', 'Spreadsheet', 'Browser'],
    correctIndex: 1,
  },

  // MS Office (8)
  {
    id: 'en-mo-1',
    category: 'MS Office',
    question: 'In MS Excel, every formula must begin with which symbol?',
    options: ['#', '=', '@', '$'],
    correctIndex: 1,
  },
  {
    id: 'en-mo-2',
    category: 'MS Office',
    question: 'Which keyboard shortcut is used to save a document in MS Word?',
    options: ['Ctrl + P', 'Ctrl + S', 'Ctrl + Z', 'Ctrl + A'],
    correctIndex: 1,
  },
  {
    id: 'en-mo-3',
    category: 'MS Office',
    question: 'In MS PowerPoint, which key starts a slideshow from the first slide?',
    options: ['F2', 'F5', 'F7', 'F12'],
    correctIndex: 1,
  },
  {
    id: 'en-mo-4',
    category: 'MS Office',
    question: 'Which Excel function finds the highest number in a range?',
    options: ['=TOP()', '=HIGH()', '=MAX()', '=LARGE()'],
    correctIndex: 2,
  },
  {
    id: 'en-mo-5',
    category: 'MS Office',
    question: 'In MS Word, which shortcut creates a new blank document?',
    options: ['Ctrl + N', 'Ctrl + O', 'Ctrl + W', 'Ctrl + M'],
    correctIndex: 0,
  },
  {
    id: 'en-mo-6',
    category: 'MS Office',
    question: 'In MS Word, what does F7 check?',
    options: [
      'Page Orientation',
      'Spelling and Grammar',
      'Font Size',
      'Word Count only',
    ],
    correctIndex: 1,
  },
  {
    id: 'en-mo-7',
    category: 'MS Office',
    question: 'In MS Excel, what is the intersection of a row and a column called?',
    options: ['Sheet', 'Box', 'Cell', 'Field'],
    correctIndex: 2,
  },
  {
    id: 'en-mo-8',
    category: 'MS Office',
    question: 'Which shortcut pastes copied text in MS Word and Excel?',
    options: ['Ctrl + C', 'Ctrl + X', 'Ctrl + V', 'Ctrl + B'],
    correctIndex: 2,
  },

  // General Knowledge (8)
  {
    id: 'en-gk-1',
    category: 'General Knowledge',
    question: 'Which is the capital city of West Bengal?',
    options: ['Siliguri', 'Durgapur', 'Kolkata', 'Howrah'],
    correctIndex: 2,
  },
  {
    id: 'en-gk-2',
    category: 'General Knowledge',
    question: 'Who is known as the Father of Computers?',
    options: ['Alan Turing', 'Charles Babbage', 'Bill Gates', 'Isaac Newton'],
    correctIndex: 1,
  },
  {
    id: 'en-gk-3',
    category: 'General Knowledge',
    question: 'Which planet is known as the Red Planet?',
    options: ['Venus', 'Mars', 'Jupiter', 'Mercury'],
    correctIndex: 1,
  },
  {
    id: 'en-gk-4',
    category: 'General Knowledge',
    question: 'How many states are there in India?',
    options: ['27', '28', '29', '30'],
    correctIndex: 1,
  },
  {
    id: 'en-gk-5',
    category: 'General Knowledge',
    question: 'Which gas do plants absorb during photosynthesis?',
    options: ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Hydrogen'],
    correctIndex: 2,
  },
  {
    id: 'en-gk-6',
    category: 'General Knowledge',
    question: 'Which river is known as the Ganga of the South?',
    options: ['Godavari', 'Krishna', 'Kaveri', 'Narmada'],
    correctIndex: 0,
  },
  {
    id: 'en-gk-7',
    category: 'General Knowledge',
    question: 'What is the national animal of India?',
    options: ['Asiatic Lion', 'Bengal Tiger', 'Indian Elephant', 'Peacock'],
    correctIndex: 1,
  },
  {
    id: 'en-gk-8',
    category: 'General Knowledge',
    question: 'Which continent is the largest by land area?',
    options: ['Africa', 'North America', 'Asia', 'Europe'],
    correctIndex: 2,
  },

  // Googly / Logic & Reasoning (8)
  {
    id: 'en-gl-1',
    category: 'Googly / Logic',
    question: 'You overtake the person in 2nd place in a race. What position are you in now?',
    options: ['1st place', '2nd place', '3rd place', 'Last place'],
    correctIndex: 1,
  },
  {
    id: 'en-gl-2',
    category: 'Googly / Logic',
    question: 'Which is heavier: 1 kg of iron or 1 kg of cotton?',
    options: ['1 kg of iron', '1 kg of cotton', 'Both weigh the same', 'Cannot tell'],
    correctIndex: 2,
  },
  {
    id: 'en-gl-3',
    category: 'Googly / Logic',
    question: 'How many months in a year have 28 days?',
    options: ['1', '2', '6', '12'],
    correctIndex: 3,
  },
  {
    id: 'en-gl-4',
    category: 'Googly / Logic',
    question: 'What comes next in the series: 2, 6, 12, 20, 30, ?',
    options: ['36', '40', '42', '44'],
    correctIndex: 2,
  },
  {
    id: 'en-gl-5',
    category: 'Googly / Logic',
    question: 'A farmer has 17 sheep. All but 9 run away. How many sheep are left?',
    options: ['8', '9', '17', '0'],
    correctIndex: 1,
  },
  {
    id: 'en-gl-6',
    category: 'Googly / Logic',
    question: 'If a rooster lays an egg on a slanted roof, which side does it roll?',
    options: ['Left side', 'Right side', 'Roosters do not lay eggs', 'Stays on top'],
    correctIndex: 2,
  },
  {
    id: 'en-gl-7',
    category: 'Googly / Logic',
    question: 'What has keys that open no locks?',
    options: ['A wallet', 'A keyboard', 'A clock', 'A window'],
    correctIndex: 1,
  },
  {
    id: 'en-gl-8',
    category: 'Googly / Logic',
    question: 'If today is Monday, what day will it be after 62 days?',
    options: ['Tuesday', 'Wednesday', 'Thursday', 'Sunday'],
    correctIndex: 2,
  },
];

const BENGALI_QUIZ_BANK: RawQuizItem[] = [
  // Basic Computer (8)
  {
    id: 'bn-bc-1',
    category: 'Basic Computer',
    question: 'কম্পিউটারের কোন অংশটিকে কম্পিউটারের মস্তিষ্ক বলা হয়?',
    options: ['RAM', 'CPU', 'হার্ড ডিস্ক', 'মনিটর'],
    correctIndex: 1,
  },
  {
    id: 'bn-bc-2',
    category: 'Basic Computer',
    question: 'বিদ্যুৎ চলে গেলে কোন মেমরির তথ্য মুছে যায়?',
    options: ['ROM', 'SSD', 'RAM', 'পেন ড্রাইভ'],
    correctIndex: 2,
  },
  {
    id: 'bn-bc-3',
    category: 'Basic Computer',
    question: 'কত বিট মিলে ১ বাইট হয়?',
    options: ['৪ বিট', '৮ বিট', '১৬ বিট', '৩২ বিট'],
    correctIndex: 1,
  },
  {
    id: 'bn-bc-4',
    category: 'Basic Computer',
    question: 'নিচের কোনটি একটি ইনপুট ডিভাইস?',
    options: ['প্রিন্টার', 'স্পিকার', 'স্ক্যানার', 'প্রজেক্টর'],
    correctIndex: 2,
  },
  {
    id: 'bn-bc-5',
    category: 'Basic Computer',
    question: 'URL-এর পূর্ণরূপ কী?',
    options: [
      'Uniform Resource Locator',
      'Universal Record Link',
      'Unique Reference List',
      'User Routing Line',
    ],
    correctIndex: 0,
  },
  {
    id: 'bn-bc-6',
    category: 'Basic Computer',
    question: 'কোন শর্টকাট দিয়ে ফাইল রিসাইকেল বিনে না পাঠিয়ে স্থায়ীভাবে মুছে ফেলা হয়?',
    options: ['Ctrl + D', 'Shift + Delete', 'Alt + Delete', 'Ctrl + Backspace'],
    correctIndex: 1,
  },
  {
    id: 'bn-bc-7',
    category: 'Basic Computer',
    question: 'PDF-এর পূর্ণরূপ কী?',
    options: [
      'Printable Data File',
      'Portable Document Format',
      'Personal Digital Folder',
      'Public Document Form',
    ],
    correctIndex: 1,
  },
  {
    id: 'bn-bc-8',
    category: 'Basic Computer',
    question: 'ভাইরাস থেকে কম্পিউটারকে রক্ষা করে কোন সফটওয়্যার?',
    options: ['কম্পাইলার', 'অ্যান্টিভাইরাস', 'স্প্রেডশিট', 'ব্রাউজার'],
    correctIndex: 1,
  },

  // MS Office (8)
  {
    id: 'bn-mo-1',
    category: 'MS Office',
    question: 'MS Excel-এ যেকোনো ফর্মুলা কোন চিহ্ন দিয়ে শুরু হয়?',
    options: ['#', '=', '@', '$'],
    correctIndex: 1,
  },
  {
    id: 'bn-mo-2',
    category: 'MS Office',
    question: 'MS Word-এ ডকুমেন্ট সেভ করার শর্টকাট কী?',
    options: ['Ctrl + P', 'Ctrl + S', 'Ctrl + Z', 'Ctrl + A'],
    correctIndex: 1,
  },
  {
    id: 'bn-mo-3',
    category: 'MS Office',
    question: 'MS PowerPoint-এ প্রথম স্লাইড থেকে স্লাইডশো শুরু করতে কোন কী চাপা হয়?',
    options: ['F2', 'F5', 'F7', 'F12'],
    correctIndex: 1,
  },
  {
    id: 'bn-mo-4',
    category: 'MS Office',
    question: 'MS Excel-এ সবচেয়ে বড় সংখ্যা বের করার ফাংশন কোনটি?',
    options: ['=TOP()', '=HIGH()', '=MAX()', '=LARGE()'],
    correctIndex: 2,
  },
  {
    id: 'bn-mo-5',
    category: 'MS Office',
    question: 'MS Word-এ নতুন ফাঁকা ডকুমেন্ট খোলার শর্টকাট কী?',
    options: ['Ctrl + N', 'Ctrl + O', 'Ctrl + W', 'Ctrl + M'],
    correctIndex: 0,
  },
  {
    id: 'bn-mo-6',
    category: 'MS Office',
    question: 'MS Word-এ F7 কী চাপলে কী পরীক্ষা হয়?',
    options: [
      'পেজ ওরিয়েন্টেশন',
      'বানান ও ব্যাকরণ (Spelling & Grammar)',
      'ফন্ট সাইজ',
      'শুধু শব্দ গণনা',
    ],
    correctIndex: 1,
  },
  {
    id: 'bn-mo-7',
    category: 'MS Office',
    question: 'MS Excel-এ সারি (Row) ও কলাম (Column)-এর ছেদবিন্দুকে কী বলে?',
    options: ['শিট', 'বক্স', 'সেল (Cell)', 'ফিল্ড'],
    correctIndex: 2,
  },
  {
    id: 'bn-mo-8',
    category: 'MS Office',
    question: 'কপি করা লেখা পেস্ট করার শর্টকাট কোনটি?',
    options: ['Ctrl + C', 'Ctrl + X', 'Ctrl + V', 'Ctrl + B'],
    correctIndex: 2,
  },

  // General Knowledge (8)
  {
    id: 'bn-gk-1',
    category: 'General Knowledge',
    question: 'পশ্চিমবঙ্গের রাজধানী কোন শহর?',
    options: ['শিলিগুড়ি', 'দুর্গাপুর', 'কলকাতা', 'হাওড়া'],
    correctIndex: 2,
  },
  {
    id: 'bn-gk-2',
    category: 'General Knowledge',
    question: 'কম্পিউটারের জনক কাকে বলা হয়?',
    options: ['অ্যালান টিউরিং', 'চার্লস ব্যাবেজ', 'বিল গেটস', 'আইজ্যাক নিউটন'],
    correctIndex: 1,
  },
  {
    id: 'bn-gk-3',
    category: 'General Knowledge',
    question: 'কোন গ্রহটিকে "লাল গ্রহ" বলা হয়?',
    options: ['শুক্র', 'মঙ্গল', 'বৃহস্পতি', 'বুধ'],
    correctIndex: 1,
  },
  {
    id: 'bn-gk-4',
    category: 'General Knowledge',
    question: 'ভারতে বর্তমানে মোট কয়টি রাজ্য আছে?',
    options: ['২৭টি', '২৮টি', '২৯টি', '৩০টি'],
    correctIndex: 1,
  },
  {
    id: 'bn-gk-5',
    category: 'General Knowledge',
    question: 'সালোকসংশ্লেষণ প্রক্রিয়ায় গাছ কোন গ্যাস গ্রহণ করে?',
    options: ['অক্সিজেন', 'নাইট্রোজেন', 'কার্বন ডাই-অক্সাইড', 'হাইড্রোজেন'],
    correctIndex: 2,
  },
  {
    id: 'bn-gk-6',
    category: 'General Knowledge',
    question: 'ভারতের কোন নদীকে "দক্ষিণ ভারতের গঙ্গা" বলা হয়?',
    options: ['গোদাবরী', 'কৃষ্ণা', 'কাবেরী', 'নর্মদা'],
    correctIndex: 0,
  },
  {
    id: 'bn-gk-7',
    category: 'General Knowledge',
    question: 'ভারতের জাতীয় পশু কোনটি?',
    options: ['সিংহ', 'রয়্যাল বেঙ্গল টাইগার', 'হাতি', 'ময়ূর'],
    correctIndex: 1,
  },
  {
    id: 'bn-gk-8',
    category: 'General Knowledge',
    question: 'আয়তনের দিক থেকে পৃথিবীর সবচেয়ে বড় মহাদেশ কোনটি?',
    options: ['আফ্রিকা', 'উত্তর আমেরিকা', 'এশিয়া', 'ইউরোপ'],
    correctIndex: 2,
  },

  // Googly / Logic & Reasoning (8)
  {
    id: 'bn-gl-1',
    category: 'Googly / Logic',
    question: 'একটি দৌড় প্রতিযোগিতায় আপনি ২য় স্থানের প্রতিযোগীকে পেছনে ফেললেন। এখন আপনার অবস্থান কত?',
    options: ['১ম স্থান', '২য় স্থান', '৩য় স্থান', 'শেষ স্থান'],
    correctIndex: 1,
  },
  {
    id: 'bn-gl-2',
    category: 'Googly / Logic',
    question: 'কোনটি বেশি ভারী: ১ কেজি লোহা নাকি ১ কেজি তুলা?',
    options: ['১ কেজি লোহা', '১ কেজি তুলা', 'দুটির ওজন সমান', 'বলা যায় না'],
    correctIndex: 2,
  },
  {
    id: 'bn-gl-3',
    category: 'Googly / Logic',
    question: 'এক বছরে কতটি মাসে ২৮ দিন থাকে?',
    options: ['১টি', '২টি', '৬টি', '১২টি'],
    correctIndex: 3,
  },
  {
    id: 'bn-gl-4',
    category: 'Googly / Logic',
    question: 'ক্রমটি সম্পূর্ণ করুন: 2, 6, 12, 20, 30, ?',
    options: ['36', '40', '42', '44'],
    correctIndex: 2,
  },
  {
    id: 'bn-gl-5',
    category: 'Googly / Logic',
    question: 'একজন কৃষকের ১৭টি ভেড়া ছিল। ৯টি ছাড়া বাকি সবগুলো পালিয়ে গেল। তার কাছে কয়টি ভেড়া থাকল?',
    options: ['৮টি', '৯টি', '১৭টি', '০টি'],
    correctIndex: 1,
  },
  {
    id: 'bn-gl-6',
    category: 'Googly / Logic',
    question: 'একটি মোরগ ঢালু ছাদের ওপর ডিম পাড়লে ডিমটি কোন দিকে গড়িয়ে পড়বে?',
    options: ['বাম দিকে', 'ডান দিকে', 'মোরগ ডিম পাড়ে না', 'উপরেই থাকবে'],
    correctIndex: 2,
  },
  {
    id: 'bn-gl-7',
    category: 'Googly / Logic',
    question: 'কিসের অনেকগুলো "কি" (Key) আছে, কিন্তু কোনো তালা খুলতে পারে না?',
    options: ['মানিব্যাগ', 'কিবোর্ড', 'ঘড়ি', 'জানালা'],
    correctIndex: 1,
  },
  {
    id: 'bn-gl-8',
    category: 'Googly / Logic',
    question: 'আজ সোমবার হলে ৬২ দিন পর কী বার হবে?',
    options: ['মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'রবিবার'],
    correctIndex: 2,
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function readRecentQuizHistory(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentQuizHistory(items: string[]): void {
  try {
    const existing = readRecentQuizHistory();
    const merged = Array.from(new Set([...items, ...existing])).slice(0, 60);
    localStorage.setItem(RECENT_IDS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
}

function randomizeOptions(item: RawQuizItem, courseId: string): ExamQuestion {
  const indexed = item.options.map((text, idx) => ({
    text,
    isCorrect: idx === item.correctIndex,
  }));
  const mixed = shuffle(indexed);
  const newCorrectIndex = Math.max(0, mixed.findIndex((x) => x.isCorrect));
  return {
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    courseId,
    category: item.category,
    question: item.question,
    options: [mixed[0].text, mixed[1].text, mixed[2].text, mixed[3].text],
    correctIndex: newCorrectIndex,
    points: 10,
  };
}

/**
 * Generates a balanced, randomized 15-question fallback quiz across the 4 exact topics:
 *  - 4 Basic Computer
 *  - 4 MS Office
 *  - 4 General Knowledge
 *  - 3 Googly / Logic
 * Prefers questions not shown in the student's recent attempts.
 */
export function buildFallback15Quiz(
  language: QuizLanguage,
  courseId: string
): ExamQuestion[] {
  const bank = language === 'bn' ? BENGALI_QUIZ_BANK : ENGLISH_QUIZ_BANK;
  const recentIds = new Set(readRecentQuizHistory());

  const quotas: Array<{ category: QuizCategory; count: number }> = [
    { category: 'Basic Computer', count: 4 },
    { category: 'MS Office', count: 4 },
    { category: 'General Knowledge', count: 4 },
    { category: 'Googly / Logic', count: 3 },
  ];

  const picked: RawQuizItem[] = [];
  quotas.forEach(({ category, count }) => {
    const allInCat = bank.filter((q) => q.category === category);
    const fresh = shuffle(allInCat.filter((q) => !recentIds.has(q.id)));
    const seen = shuffle(allInCat.filter((q) => recentIds.has(q.id)));
    picked.push(...[...fresh, ...seen].slice(0, count));
  });

  recordRecentQuizHistory(picked.map((p) => p.id));
  return shuffle(picked).map((item) => randomizeOptions(item, courseId));
}
