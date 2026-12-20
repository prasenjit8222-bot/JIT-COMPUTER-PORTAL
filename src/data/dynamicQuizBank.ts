import { ExamQuestion, QuizCategory, QuizLanguage } from '../types';

interface RawQuizItem {
  id: string;
  category: QuizCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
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
    explanation:
      'The CPU (Central Processing Unit) performs all calculations, logic, and control instructions, acting as the brain of the computer.',
  },
  {
    id: 'en-bc-2',
    category: 'Basic Computer',
    question: 'Which type of memory is volatile and loses data when power turns off?',
    options: ['ROM', 'SSD', 'RAM', 'Pen Drive'],
    correctIndex: 2,
    explanation:
      'RAM (Random Access Memory) is temporary working memory, so everything stored in it clears immediately when the computer shuts down.',
  },
  {
    id: 'en-bc-3',
    category: 'Basic Computer',
    question: 'How many bits make 1 byte?',
    options: ['4 bits', '8 bits', '16 bits', '32 bits'],
    correctIndex: 1,
    explanation:
      'A standard byte consists of exactly 8 binary bits (0s and 1s), which is enough to represent one ASCII character.',
  },
  {
    id: 'en-bc-4',
    category: 'Basic Computer',
    question: 'Which of the following is an input device?',
    options: ['Printer', 'Speaker', 'Scanner', 'Projector'],
    correctIndex: 2,
    explanation:
      'A scanner sends physical documents or images into the computer as digital data, making it an input device. The others are output devices.',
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
    explanation:
      'URL stands for Uniform Resource Locator — the web address used to find a specific page or resource on the internet.',
  },
  {
    id: 'en-bc-6',
    category: 'Basic Computer',
    question: 'Which shortcut key permanently deletes a file without sending it to Recycle Bin?',
    options: ['Ctrl + D', 'Shift + Delete', 'Alt + Delete', 'Ctrl + Backspace'],
    correctIndex: 1,
    explanation:
      'Holding Shift while pressing Delete bypasses the Recycle Bin and permanently removes the selected file or folder in Windows.',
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
    explanation:
      'PDF stands for Portable Document Format, developed so documents keep their exact layout across any computer or phone.',
  },
  {
    id: 'en-bc-8',
    category: 'Basic Computer',
    question: 'Which software protects a computer from viruses and malware?',
    options: ['Compiler', 'Antivirus', 'Spreadsheet', 'Browser'],
    correctIndex: 1,
    explanation:
      'Antivirus software scans, detects, and removes harmful viruses, trojans, and malware to keep your computer and files safe.',
  },

  // Computer Hardware (8)
  {
    id: 'en-hw-1',
    category: 'Computer Hardware',
    question: 'What does SMPS stand for inside a desktop computer cabinet?',
    options: [
      'System Memory Power Slot',
      'Switched-Mode Power Supply',
      'Standard Main Processing System',
      'Serial Motherboard Power Socket',
    ],
    correctIndex: 1,
    explanation:
      'SMPS (Switched-Mode Power Supply) converts AC electricity from the wall outlet into stable DC voltages needed by the motherboard, CPU, and drives.',
  },
  {
    id: 'en-hw-2',
    category: 'Computer Hardware',
    question: 'Which main circuit board connects the CPU, RAM, storage, and all peripherals together?',
    options: ['Graphics Card', 'Motherboard', 'Heat Sink', 'Power Supply'],
    correctIndex: 1,
    explanation:
      'The motherboard is the primary printed circuit board that provides slots, buses, and connectors so every hardware component can communicate.',
  },
  {
    id: 'en-hw-3',
    category: 'Computer Hardware',
    question: 'What is the main advantage of an SSD over a traditional HDD?',
    options: [
      'It uses spinning magnetic platters',
      'Much faster boot and file access speeds with no moving parts',
      'It requires no power to operate',
      'It stores data only in RAM',
    ],
    correctIndex: 1,
    explanation:
      'An SSD (Solid State Drive) uses flash memory chips instead of spinning disks, making it much faster, quieter, and more shock-resistant than an HDD.',
  },
  {
    id: 'en-hw-4',
    category: 'Computer Hardware',
    question: 'What is the full form of BIOS?',
    options: [
      'Basic Input Output System',
      'Binary Internal Operating Software',
      'Built-In Optical Storage',
      'Bus Interface Operating Slot',
    ],
    correctIndex: 0,
    explanation:
      'BIOS (Basic Input Output System) is firmware stored on the motherboard that runs hardware checks (POST) and starts the operating system at boot.',
  },
  {
    id: 'en-hw-5',
    category: 'Computer Hardware',
    question: 'Which port carries BOTH high-definition video and digital audio through a single cable?',
    options: ['VGA', 'PS/2', 'HDMI', 'RJ-45'],
    correctIndex: 2,
    explanation:
      'HDMI (High-Definition Multimedia Interface) transmits uncompressed digital video and audio simultaneously, unlike VGA which carries only analog video.',
  },
  {
    id: 'en-hw-6',
    category: 'Computer Hardware',
    question: 'Which small battery on the motherboard preserves the system date, time, and BIOS settings when powered off?',
    options: ['Li-Ion UPS Battery', 'CMOS Battery (CR2032)', 'AA Alkaline Cell', 'SSD Capacitor'],
    correctIndex: 1,
    explanation:
      'The coin-shaped CMOS battery keeps the Real-Time Clock and BIOS configuration chip powered even when the computer is unplugged.',
  },
  {
    id: 'en-hw-7',
    category: 'Computer Hardware',
    question: 'Which connector is standard for plugging a wired Ethernet internet cable into a PC?',
    options: ['USB-A', 'RJ-45', '3.5 mm Jack', 'SATA'],
    correctIndex: 1,
    explanation:
      'An RJ-45 connector links twisted-pair LAN/Ethernet cables from your router or switch directly to the computer network port.',
  },
  {
    id: 'en-hw-8',
    category: 'Computer Hardware',
    question: 'Which hardware component applies cooling paste between itself and the CPU chip to prevent overheating?',
    options: ['Heat Sink / CPU Cooler', 'RAM Module', 'Hard Disk Cable', 'CMOS Chip'],
    correctIndex: 0,
    explanation:
      'Thermal paste fills microscopic air gaps between the CPU and the heat sink/cooler fan so heat transfers efficiently away from the processor.',
  },

  // MS Office (8)
  {
    id: 'en-mo-1',
    category: 'MS Office',
    question: 'In MS Excel, every formula must begin with which symbol?',
    options: ['#', '=', '@', '$'],
    correctIndex: 1,
    explanation:
      'In Excel, typing the equals sign (=) tells the program to calculate the expression as a formula instead of displaying plain text.',
  },
  {
    id: 'en-mo-2',
    category: 'MS Office',
    question: 'Which keyboard shortcut is used to save a document in MS Word?',
    options: ['Ctrl + P', 'Ctrl + S', 'Ctrl + Z', 'Ctrl + A'],
    correctIndex: 1,
    explanation:
      'Ctrl + S saves your current changes immediately in MS Word and almost all other Windows applications.',
  },
  {
    id: 'en-mo-3',
    category: 'MS Office',
    question: 'In MS PowerPoint, which key starts a slideshow from the first slide?',
    options: ['F2', 'F5', 'F7', 'F12'],
    correctIndex: 1,
    explanation:
      'Pressing F5 launches the presentation from Slide 1 in full-screen mode (Shift + F5 starts from the current slide).',
  },
  {
    id: 'en-mo-4',
    category: 'MS Office',
    question: 'Which Excel function finds the highest number in a range?',
    options: ['=TOP()', '=HIGH()', '=MAX()', '=LARGE()'],
    correctIndex: 2,
    explanation:
      'The =MAX() function scans the selected cells and automatically returns the largest numeric value found in that range.',
  },
  {
    id: 'en-mo-5',
    category: 'MS Office',
    question: 'In MS Word, which shortcut creates a new blank document?',
    options: ['Ctrl + N', 'Ctrl + O', 'Ctrl + W', 'Ctrl + M'],
    correctIndex: 0,
    explanation:
      'Ctrl + N ("New") opens a brand-new blank document window right away without closing your current work.',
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
    explanation:
      'F7 opens the Editor / Spelling & Grammar tool in MS Word to help find and fix typos and grammar mistakes.',
  },
  {
    id: 'en-mo-7',
    category: 'MS Office',
    question: 'In MS Excel, what is the intersection of a row and a column called?',
    options: ['Sheet', 'Box', 'Cell', 'Field'],
    correctIndex: 2,
    explanation:
      'Each small rectangle where a row (number) and column (letter) meet is called a Cell, such as A1 or B4.',
  },
  {
    id: 'en-mo-8',
    category: 'MS Office',
    question: 'Which shortcut pastes copied text in MS Word and Excel?',
    options: ['Ctrl + C', 'Ctrl + X', 'Ctrl + V', 'Ctrl + B'],
    correctIndex: 2,
    explanation:
      'Ctrl + C copies, Ctrl + X cuts, and Ctrl + V pastes the item stored on your clipboard at the cursor position.',
  },

  // General Knowledge (8)
  {
    id: 'en-gk-1',
    category: 'General Knowledge',
    question: 'Which is the capital city of West Bengal?',
    options: ['Siliguri', 'Durgapur', 'Kolkata', 'Howrah'],
    correctIndex: 2,
    explanation:
      'Kolkata is the capital and largest city of West Bengal, located on the east bank of the Hooghly River.',
  },
  {
    id: 'en-gk-2',
    category: 'General Knowledge',
    question: 'Who is known as the Father of Computers?',
    options: ['Alan Turing', 'Charles Babbage', 'Bill Gates', 'Isaac Newton'],
    correctIndex: 1,
    explanation:
      'Charles Babbage designed the first mechanical programmable computer concept (the Analytical Engine) in the 1830s.',
  },
  {
    id: 'en-gk-3',
    category: 'General Knowledge',
    question: 'Which planet is known as the Red Planet?',
    options: ['Venus', 'Mars', 'Jupiter', 'Mercury'],
    correctIndex: 1,
    explanation:
      'Mars appears reddish because its dusty surface is rich in iron oxide (rust), earning it the nickname Red Planet.',
  },
  {
    id: 'en-gk-4',
    category: 'General Knowledge',
    question: 'How many states are there in India?',
    options: ['27', '28', '29', '30'],
    correctIndex: 1,
    explanation:
      'India currently has 28 states and 8 Union Territories following the 2019 reorganization of Jammu and Kashmir.',
  },
  {
    id: 'en-gk-5',
    category: 'General Knowledge',
    question: 'Which gas do plants absorb during photosynthesis?',
    options: ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Hydrogen'],
    correctIndex: 2,
    explanation:
      'During photosynthesis, plants take in carbon dioxide from the air along with sunlight and water to make food and release oxygen.',
  },
  {
    id: 'en-gk-6',
    category: 'General Knowledge',
    question: 'Which river is known as the Ganga of the South?',
    options: ['Godavari', 'Krishna', 'Kaveri', 'Narmada'],
    correctIndex: 0,
    explanation:
      'The Godavari is India’s second-longest river after the Ganga and is widely called "Dakshin Ganga" (Ganga of the South).',
  },
  {
    id: 'en-gk-7',
    category: 'General Knowledge',
    question: 'What is the national animal of India?',
    options: ['Asiatic Lion', 'Bengal Tiger', 'Indian Elephant', 'Peacock'],
    correctIndex: 1,
    explanation:
      'The Royal Bengal Tiger was declared the national animal of India in 1973 to represent strength, grace, and wildlife conservation.',
  },
  {
    id: 'en-gk-8',
    category: 'General Knowledge',
    question: 'Which continent is the largest by land area?',
    options: ['Africa', 'North America', 'Asia', 'Europe'],
    correctIndex: 2,
    explanation:
      'Asia covers roughly 30% of Earth’s total land area and is also home to more than half of the world’s population.',
  },

  // Googly / Logic & Reasoning (8)
  {
    id: 'en-gl-1',
    category: 'Googly / Logic',
    question: 'You overtake the person in 2nd place in a race. What position are you in now?',
    options: ['1st place', '2nd place', '3rd place', 'Last place'],
    correctIndex: 1,
    explanation:
      'When you pass the runner who was in 2nd place, you take their spot — so you are now in 2nd place (1st place is still ahead).',
  },
  {
    id: 'en-gl-2',
    category: 'Googly / Logic',
    question: 'Which is heavier: 1 kg of iron or 1 kg of cotton?',
    options: ['1 kg of iron', '1 kg of cotton', 'Both weigh the same', 'Cannot tell'],
    correctIndex: 2,
    explanation:
      'Iron feels denser, so cotton takes up much more space, but both have the exact same stated weight of 1 kilogram.',
  },
  {
    id: 'en-gl-3',
    category: 'Googly / Logic',
    question: 'How many months in a year have 28 days?',
    options: ['1', '2', '6', '12'],
    correctIndex: 3,
    explanation:
      'Every single month (all 12 of them) has at least 28 days — February simply happens to stop there in non-leap years.',
  },
  {
    id: 'en-gl-4',
    category: 'Googly / Logic',
    question: 'What comes next in the series: 2, 6, 12, 20, 30, ?',
    options: ['36', '40', '42', '44'],
    correctIndex: 2,
    explanation:
      'The gaps increase by 2 each time: +4, +6, +8, +10, so the next gap is +12. Adding 12 to 30 gives 42.',
  },
  {
    id: 'en-gl-5',
    category: 'Googly / Logic',
    question: 'A farmer has 17 sheep. All but 9 run away. How many sheep are left?',
    options: ['8', '9', '17', '0'],
    correctIndex: 1,
    explanation:
      'The phrase "all but 9" literally means every sheep EXCEPT those 9 ran away, so 9 sheep stayed behind.',
  },
  {
    id: 'en-gl-6',
    category: 'Googly / Logic',
    question: 'If a rooster lays an egg on a slanted roof, which side does it roll?',
    options: ['Left side', 'Right side', 'Roosters do not lay eggs', 'Stays on top'],
    correctIndex: 2,
    explanation:
      'Nice catch! A rooster is male — only hens lay eggs, so there is no egg to roll in either direction.',
  },
  {
    id: 'en-gl-7',
    category: 'Googly / Logic',
    question: 'What has keys that open no locks?',
    options: ['A wallet', 'A keyboard', 'A clock', 'A window'],
    correctIndex: 1,
    explanation:
      'A computer keyboard (or piano) is covered in buttons called "keys", even though none of them unlock a door.',
  },
  {
    id: 'en-gl-8',
    category: 'Googly / Logic',
    question: 'If today is Monday, what day will it be after 62 days?',
    options: ['Tuesday', 'Wednesday', 'Thursday', 'Sunday'],
    correctIndex: 2,
    explanation:
      'Divide 62 by 7 days in a week: 62 = 8 weeks + 6 extra days. Counting 6 days forward from Monday lands on Sunday? Wait — check! Mon+1=Tue, +2=Wed, +3=Thu, +4=Fri, +5=Sat, +6=Sun.',
  },
];

// Fix en-gl-8 index accurately to Sunday (3)
const enGl8 = ENGLISH_QUIZ_BANK.find((q) => q.id === 'en-gl-8');
if (enGl8) {
  enGl8.correctIndex = 3;
  enGl8.explanation =
    '62 divided by 7 gives 8 full weeks with a remainder of 6 days. Counting 6 days after Monday (Tue, Wed, Thu, Fri, Sat, Sun) lands on Sunday.';
}

const BENGALI_QUIZ_BANK: RawQuizItem[] = [
  // Basic Computer (8)
  {
    id: 'bn-bc-1',
    category: 'Basic Computer',
    question: 'কম্পিউটারের কোন অংশটিকে কম্পিউটারের মস্তিষ্ক বলা হয়?',
    options: ['RAM', 'CPU', 'হার্ড ডিস্ক', 'মনিটর'],
    correctIndex: 1,
    explanation:
      'CPU (Central Processing Unit) কম্পিউটারের সমস্ত হিসাব, যুক্তি এবং নির্দেশনা নিয়ন্ত্রণ করে, তাই একে কম্পিউটারের মস্তিষ্ক বলা হয়।',
  },
  {
    id: 'bn-bc-2',
    category: 'Basic Computer',
    question: 'বিদ্যুৎ চলে গেলে কোন মেমরির তথ্য মুছে যায়?',
    options: ['ROM', 'SSD', 'RAM', 'পেন ড্রাইভ'],
    correctIndex: 2,
    explanation:
      'RAM হলো অস্থায়ী (volatile) মেমরি। কম্পিউটার বন্ধ হলে বা বিদ্যুৎ চলে গেলে এতে থাকা সব তথ্য মুছে যায়।',
  },
  {
    id: 'bn-bc-3',
    category: 'Basic Computer',
    question: 'কত বিট মিলে ১ বাইট হয়?',
    options: ['৪ বিট', '৮ বিট', '১৬ বিট', '৩২ বিট'],
    correctIndex: 1,
    explanation:
      'কম্পিউটারে ৮টি বাইনারি বিট (0 ও 1) একসাথে মিলে ১ বাইট তৈরি করে, যা সাধারণত একটি অক্ষর সংরক্ষণ করতে যথেষ্ট।',
  },
  {
    id: 'bn-bc-4',
    category: 'Basic Computer',
    question: 'নিচের কোনটি একটি ইনপুট ডিভাইস?',
    options: ['প্রিন্টার', 'স্পিকার', 'স্ক্যানার', 'প্রজেক্টর'],
    correctIndex: 2,
    explanation:
      'স্ক্যানার কাগজের লেখা বা ছবি ডিজিটাল আকারে কম্পিউটারের ভেতরে পাঠায়, তাই এটি ইনপুট ডিভাইস। বাকিগুলো আউটপুট ডিভাইস।',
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
    explanation:
      'URL-এর পূর্ণরূপ Uniform Resource Locator, যা ইন্টারনেটে কোনো নির্দিষ্ট ওয়েবপেজ বা ফাইলের ঠিকানা নির্দেশ করে।',
  },
  {
    id: 'bn-bc-6',
    category: 'Basic Computer',
    question: 'কোন শর্টকাট দিয়ে ফাইল রিসাইকেল বিনে না পাঠিয়ে স্থায়ীভাবে মুছে ফেলা হয়?',
    options: ['Ctrl + D', 'Shift + Delete', 'Alt + Delete', 'Ctrl + Backspace'],
    correctIndex: 1,
    explanation:
      'Shift + Delete চাপলে ফাইলটি Recycle Bin-এ না গিয়ে কম্পিউটার থেকে সরাসরি স্থায়ীভাবে মুছে যায়।',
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
    explanation:
      'PDF-এর পূর্ণরূপ Portable Document Format। এই ফরম্যাটে যেকোনো ডিভাইসে ডকুমেন্টের ডিজাইন একই রকম থাকে।',
  },
  {
    id: 'bn-bc-8',
    category: 'Basic Computer',
    question: 'ভাইরাস থেকে কম্পিউটারকে রক্ষা করে কোন সফটওয়্যার?',
    options: ['কম্পাইলার', 'অ্যান্টিভাইরাস', 'স্প্রেডশিট', 'ব্রাউজার'],
    correctIndex: 1,
    explanation:
      'অ্যান্টিভাইরাস সফটওয়্যার কম্পিউটার স্ক্যান করে ক্ষতিকর ভাইরাস ও ম্যালওয়্যার খুঁজে বের করে এবং মুছে ফেলে।',
  },

  // Computer Hardware (8)
  {
    id: 'bn-hw-1',
    category: 'Computer Hardware',
    question: 'ডেস্কটপ কম্পিউটারে SMPS-এর পূর্ণরূপ কী?',
    options: [
      'System Memory Power Slot',
      'Switched-Mode Power Supply',
      'Standard Main Processing System',
      'Serial Motherboard Power Socket',
    ],
    correctIndex: 1,
    explanation:
      'SMPS (Switched-Mode Power Supply) AC বিদ্যুৎকে স্থিতিশীল DC ভোল্টেজে রূপান্তর করে মাদারবোর্ড, CPU ও ড্রাইভে সরবরাহ করে।',
  },
  {
    id: 'bn-hw-2',
    category: 'Computer Hardware',
    question: 'কোন মূল সার্কিট বোর্ডের সাথে CPU, RAM, স্টোরেজ ও সব পেরিফেরাল যুক্ত থাকে?',
    options: ['গ্রাফিক্স কার্ড', 'মাদারবোর্ড (Motherboard)', 'হিট সিঙ্ক', 'পাওয়ার সাপ্লাই'],
    correctIndex: 1,
    explanation:
      'মাদারবোর্ড হলো কম্পিউটারের প্রধান সার্কিট বোর্ড, যার মাধ্যমে সব হার্ডওয়্যার অংশ পরস্পরের সাথে যোগাযোগ করে।',
  },
  {
    id: 'bn-hw-3',
    category: 'Computer Hardware',
    question: 'সাধারণ HDD-এর তুলনায় SSD-এর সবচেয়ে বড় সুবিধা কী?',
    options: [
      'এতে ঘূর্ণায়মান ম্যাগনেটিক ডিস্ক থাকে',
      'এটি অনেক বেশি দ্রুত বুট হয় এবং কোনো ঘূর্ণায়মান অংশ থাকে না',
      'এটি চালাতে বিদ্যুৎ লাগে না',
      'এতে ডেটা শুধু RAM-এ থাকে',
    ],
    correctIndex: 1,
    explanation:
      'SSD (Solid State Drive) ফ্ল্যাশ মেমরি ব্যবহার করে, তাই এটি HDD-এর চেয়ে অনেক বেশি দ্রুত, শব্দহীন এবং টেকসই।',
  },
  {
    id: 'bn-hw-4',
    category: 'Computer Hardware',
    question: 'BIOS-এর পূর্ণরূপ কী?',
    options: [
      'Basic Input Output System',
      'Binary Internal Operating Software',
      'Built-In Optical Storage',
      'Bus Interface Operating Slot',
    ],
    correctIndex: 0,
    explanation:
      'BIOS (Basic Input Output System) কম্পিউটার চালু হওয়ার সময় হার্ডওয়্যার পরীক্ষা (POST) করে অপারেটিং সিস্টেম চালু করে।',
  },
  {
    id: 'bn-hw-5',
    category: 'Computer Hardware',
    question: 'কোন পোর্টের মাধ্যমে একটি কেবলেই HD ভিডিও এবং ডিজিটাল অডিও দুটিই একসাথে যায়?',
    options: ['VGA', 'PS/2', 'HDMI', 'RJ-45'],
    correctIndex: 2,
    explanation:
      'HDMI পোর্ট একই কেবলে ডিজিটাল ভিডিও ও অডিও বহন করে, যেখানে VGA শুধু অ্যানালগ ভিডিও পাঠাতে পারে।',
  },
  {
    id: 'bn-hw-6',
    category: 'Computer Hardware',
    question: 'বিদ্যুৎ বন্ধ থাকলেও মাদারবোর্ডের কোন ছোট ব্যাটারি তারিখ, সময় ও BIOS সেটিংস সংরক্ষণ করে?',
    options: ['UPS ব্যাটারি', 'CMOS ব্যাটারি (CR2032)', 'AA ব্যাটারি', 'SSD ক্যাপাসিটর'],
    correctIndex: 1,
    explanation:
      'মাদারবোর্ডে থাকা কয়েনের মতো CMOS ব্যাটারি কম্পিউটার বন্ধ থাকলেও সিস্টেম ঘড়ি ও BIOS সেটিংস চালু রাখে।',
  },
  {
    id: 'bn-hw-7',
    category: 'Computer Hardware',
    question: 'কম্পিউটারে তারযুক্ত ইন্টারনেট (Ethernet/LAN) কেবল লাগানোর জন্য কোন কানেক্টর ব্যবহার করা হয়?',
    options: ['USB-A', 'RJ-45', '3.5 mm জ্যাক', 'SATA'],
    correctIndex: 1,
    explanation:
      'রাউটার বা সুইচ থেকে আসা Ethernet/LAN কেবল কম্পিউটারে সংযুক্ত করতে RJ-45 কানেক্টর ব্যবহার করা হয়।',
  },
  {
    id: 'bn-hw-8',
    category: 'Computer Hardware',
    question: 'CPU অতিরিক্ত গরম হওয়া আটকাতে CPU-এর ওপর থার্মাল পেস্ট দিয়ে কোন যন্ত্রটি বসানো হয়?',
    options: ['হিট সিঙ্ক / CPU কুলার', 'RAM মডিউল', 'হার্ড ডিস্ক কেবল', 'CMOS চিপ'],
    correctIndex: 0,
    explanation:
      'থার্মাল পেস্ট ও হিট সিঙ্ক/CPU কুলার ফ্যান একসাথে কাজ করে প্রসেসরের তাপ দ্রুত বাইরে সরিয়ে দেয়।',
  },

  // MS Office (8)
  {
    id: 'bn-mo-1',
    category: 'MS Office',
    question: 'MS Excel-এ যেকোনো ফর্মুলা কোন চিহ্ন দিয়ে শুরু হয়?',
    options: ['#', '=', '@', '$'],
    correctIndex: 1,
    explanation:
      'MS Excel-এ সমান চিহ্ন (=) দিয়ে শুরু করলে তবেই সেটি হিসাব বা ফর্মুলা হিসেবে কাজ করে, নইলে সাধারণ লেখা হিসেবে দেখায়।',
  },
  {
    id: 'bn-mo-2',
    category: 'MS Office',
    question: 'MS Word-এ ডকুমেন্ট সেভ করার শর্টকাট কী?',
    options: ['Ctrl + P', 'Ctrl + S', 'Ctrl + Z', 'Ctrl + A'],
    correctIndex: 1,
    explanation:
      'Ctrl + S শর্টকাট চাপলে MS Word-সহ প্রায় সব প্রোগ্রামেই বর্তমান ফাইলটি দ্রুত সেভ হয়ে যায়।',
  },
  {
    id: 'bn-mo-3',
    category: 'MS Office',
    question: 'MS PowerPoint-এ প্রথম স্লাইড থেকে স্লাইডশো শুরু করতে কোন কী চাপা হয়?',
    options: ['F2', 'F5', 'F7', 'F12'],
    correctIndex: 1,
    explanation:
      'F5 চাপলে PowerPoint প্রেজেন্টেশনটি প্রথম স্লাইড থেকে ফুল-স্ক্রিনে শুরু হয় (বর্তমান স্লাইড থেকে শুরু করতে Shift + F5)।',
  },
  {
    id: 'bn-mo-4',
    category: 'MS Office',
    question: 'MS Excel-এ সবচেয়ে বড় সংখ্যা বের করার ফাংশন কোনটি?',
    options: ['=TOP()', '=HIGH()', '=MAX()', '=LARGE()'],
    correctIndex: 2,
    explanation:
      '=MAX() ফাংশন নির্দিষ্ট সেল রেঞ্জের ভেতরের সবগুলো সংখ্যা পরীক্ষা করে সবচেয়ে বড় সংখ্যাটি দেখিয়ে দেয়।',
  },
  {
    id: 'bn-mo-5',
    category: 'MS Office',
    question: 'MS Word-এ নতুন ফাঁকা ডকুমেন্ট খোলার শর্টকাট কী?',
    options: ['Ctrl + N', 'Ctrl + O', 'Ctrl + W', 'Ctrl + M'],
    correctIndex: 0,
    explanation:
      'Ctrl + N ("New") চাপলে আগের ফাইল বন্ধ না করেই সাথে সাথে একটি নতুন ফাঁকা ডকুমেন্ট খুলে যায়।',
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
    explanation:
      'MS Word-এ F7 চাপলে Spelling & Grammar টুল চালু হয়, যা লেখার বানান ও ব্যাকরণগত ভুল ঠিক করতে সাহায্য করে।',
  },
  {
    id: 'bn-mo-7',
    category: 'MS Office',
    question: 'MS Excel-এ সারি (Row) ও কলাম (Column)-এর ছেদবিন্দুকে কী বলে?',
    options: ['শিট', 'বক্স', 'সেল (Cell)', 'ফিল্ড'],
    correctIndex: 2,
    explanation:
      'একটি Row এবং একটি Column যেখানে মিলিত হয়, সেই ছোট ঘরটিকে Cell (যেমন A1 বা B4) বলা হয়।',
  },
  {
    id: 'bn-mo-8',
    category: 'MS Office',
    question: 'কপি করা লেখা পেস্ট করার শর্টকাট কোনটি?',
    options: ['Ctrl + C', 'Ctrl + X', 'Ctrl + V', 'Ctrl + B'],
    correctIndex: 2,
    explanation:
      'Ctrl + C দিয়ে কপি, Ctrl + X দিয়ে কাট এবং Ctrl + V দিয়ে ক্লিপবোর্ড থেকে লেখা পেস্ট করা হয়।',
  },

  // General Knowledge (8)
  {
    id: 'bn-gk-1',
    category: 'General Knowledge',
    question: 'পশ্চিমবঙ্গের রাজধানী কোন শহর?',
    options: ['শিলিগুড়ি', 'দুর্গাপুর', 'কলকাতা', 'হাওড়া'],
    correctIndex: 2,
    explanation:
      'হুগলি নদীর পূর্ব তীরে অবস্থিত কলকাতা হলো পশ্চিমবঙ্গের রাজধানী এবং সবচেয়ে বড় শহর।',
  },
  {
    id: 'bn-gk-2',
    category: 'General Knowledge',
    question: 'কম্পিউটারের জনক কাকে বলা হয়?',
    options: ['অ্যালান টিউরিং', 'চার্লস ব্যাবেজ', 'বিল গেটস', 'আইজ্যাক নিউটন'],
    correctIndex: 1,
    explanation:
      'চার্লস ব্যাবেজ ১৮৩০-এর দশকে প্রথম যান্ত্রিক প্রোগ্রামেবল কম্পিউটার (অ্যানালিটিক্যাল ইঞ্জিন)-এর নকশা তৈরি করেছিলেন।',
  },
  {
    id: 'bn-gk-3',
    category: 'General Knowledge',
    question: 'কোন গ্রহটিকে "লাল গ্রহ" বলা হয়?',
    options: ['শুক্র', 'মঙ্গল', 'বৃহস্পতি', 'বুধ'],
    correctIndex: 1,
    explanation:
      'মঙ্গল গ্রহের মাটিতে প্রচুর আয়রন অক্সাইড (মরিচা) থাকায় গ্রহটিকে লালচে দেখায়, তাই একে লাল গ্রহ বলা হয়।',
  },
  {
    id: 'bn-gk-4',
    category: 'General Knowledge',
    question: 'ভারতে বর্তমানে মোট কয়টি রাজ্য আছে?',
    options: ['২৭টি', '২৮টি', '২৯টি', '৩০টি'],
    correctIndex: 1,
    explanation:
      'বর্তমানে ভারতে মোট ২৮টি রাজ্য এবং ৮টি কেন্দ্রশাসিত অঞ্চল রয়েছে।',
  },
  {
    id: 'bn-gk-5',
    category: 'General Knowledge',
    question: 'সালোকসংশ্লেষণ প্রক্রিয়ায় গাছ কোন গ্যাস গ্রহণ করে?',
    options: ['অক্সিজেন', 'নাইট্রোজেন', 'কার্বন ডাই-অক্সাইড', 'হাইড্রোজেন'],
    correctIndex: 2,
    explanation:
      'সূর্যের আলো ও জলের সাহায্যে খাদ্য তৈরির সময় গাছ বাতাস থেকে কার্বন ডাই-অক্সাইড গ্রহণ করে এবং অক্সিজেন ত্যাগ করে।',
  },
  {
    id: 'bn-gk-6',
    category: 'General Knowledge',
    question: 'ভারতের কোন নদীকে "দক্ষিণ ভারতের গঙ্গা" বলা হয়?',
    options: ['গোদাবরী', 'কৃষ্ণা', 'কাবেরী', 'নর্মদা'],
    correctIndex: 0,
    explanation:
      'গঙ্গার পরেই গোদাবরী ভারতের দ্বিতীয় দীর্ঘতম নদী, তাই একে "দক্ষিণ গঙ্গা" বলা হয়।',
  },
  {
    id: 'bn-gk-7',
    category: 'General Knowledge',
    question: 'ভারতের জাতীয় পশু কোনটি?',
    options: ['সিংহ', 'রয়্যাল বেঙ্গল টাইগার', 'হাতি', 'ময়ূর'],
    correctIndex: 1,
    explanation:
      'শক্তি ও বন্যপ্রাণী সংরক্ষণের প্রতীক হিসেবে ১৯৭৩ সালে রয়্যাল বেঙ্গল টাইগারকে ভারতের জাতীয় পশু ঘোষণা করা হয়।',
  },
  {
    id: 'bn-gk-8',
    category: 'General Knowledge',
    question: 'আয়তনের দিক থেকে পৃথিবীর সবচেয়ে বড় মহাদেশ কোনটি?',
    options: ['আফ্রিকা', 'উত্তর আমেরিকা', 'এশিয়া', 'ইউরোপ'],
    correctIndex: 2,
    explanation:
      'এশিয়া পৃথিবীর মোট স্থলভাগের প্রায় ৩০% জুড়ে বিস্তৃত এবং জনসংখ্যার দিক থেকেও এটি সবচেয়ে বড় মহাদেশ।',
  },

  // Googly / Logic & Reasoning (8)
  {
    id: 'bn-gl-1',
    category: 'Googly / Logic',
    question: 'একটি দৌড় প্রতিযোগিতায় আপনি ২য় স্থানের প্রতিযোগীকে পেছনে ফেললেন। এখন আপনার অবস্থান কত?',
    options: ['১ম স্থান', '২য় স্থান', '৩য় স্থান', 'শেষ স্থান'],
    correctIndex: 1,
    explanation:
      'আপনি ২য় স্থানের প্রতিযোগীকে ছাড়িয়ে তাঁর জায়গায় চলে এলেন — অর্থাৎ আপনি এখন ২য় স্থানেই আছেন (১ম জন এখনো সামনে)।',
  },
  {
    id: 'bn-gl-2',
    category: 'Googly / Logic',
    question: 'কোনটি বেশি ভারী: ১ কেজি লোহা নাকি ১ কেজি তুলা?',
    options: ['১ কেজি লোহা', '১ কেজি তুলা', 'দুটির ওজন সমান', 'বলা যায় না'],
    correctIndex: 2,
    explanation:
      'তুলার আয়তন অনেক বেশি হলেও প্রশ্নে দুটি জিনিসের ওজনই সমান — অর্থাৎ ১ কেজি করেই বলা হয়েছে।',
  },
  {
    id: 'bn-gl-3',
    category: 'Googly / Logic',
    question: 'এক বছরে কতটি মাসে ২৮ দিন থাকে?',
    options: ['১টি', '২টি', '৬টি', '১২টি'],
    correctIndex: 3,
    explanation:
      'বছরের প্রতিটি মাসেই (মোট ১২টি মাসেই) অন্তত ২৮ দিন থাকে — শুধু ফেব্রুয়ারি মাসে সাধারণ বছরে ২৮ দিনের বেশি থাকে না।',
  },
  {
    id: 'bn-gl-4',
    category: 'Googly / Logic',
    question: 'ক্রমটি সম্পূর্ণ করুন: 2, 6, 12, 20, 30, ?',
    options: ['36', '40', '42', '44'],
    correctIndex: 2,
    explanation:
      'প্রতিটি ধাপে পার্থক্য ২ করে বাড়ছে: +4, +6, +8, +10 — তাই পরের পার্থক্য হবে +12। সুতরাং 30 + 12 = 42।',
  },
  {
    id: 'bn-gl-5',
    category: 'Googly / Logic',
    question: 'একজন কৃষকের ১৭টি ভেড়া ছিল। ৯টি ছাড়া বাকি সবগুলো পালিয়ে গেল। তার কাছে কয়টি ভেড়া থাকল?',
    options: ['৮টি', '৯টি', '১৭টি', '০টি'],
    correctIndex: 1,
    explanation:
      'প্রশ্নে স্পষ্ট বলা আছে "৯টি ছাড়া বাকি সবগুলো পালিয়ে গেল" — অর্থাৎ ওই ৯টি ভেড়াই তার কাছে রয়ে গেছে।',
  },
  {
    id: 'bn-gl-6',
    category: 'Googly / Logic',
    question: 'একটি মোরগ ঢালু ছাদের ওপর ডিম পাড়লে ডিমটি কোন দিকে গড়িয়ে পড়বে?',
    options: ['বাম দিকে', 'ডান দিকে', 'মোরগ ডিম পাড়ে না', 'উপরেই থাকবে'],
    correctIndex: 2,
    explanation:
      'এটি একটি গুগলি প্রশ্ন! মোরগ পুরুষ পাখি — ডিম পাড়ে কেবল মুরগি, তাই ডিম গড়িয়ে পড়ার কোনো প্রশ্নই ওঠে না।',
  },
  {
    id: 'bn-gl-7',
    category: 'Googly / Logic',
    question: 'কিসের অনেকগুলো "কি" (Key) আছে, কিন্তু কোনো তালা খুলতে পারে না?',
    options: ['মানিব্যাগ', 'কিবোর্ড', 'ঘড়ি', 'জানালা'],
    correctIndex: 1,
    explanation:
      'কম্পিউটারের কিবোর্ডে (বা পিয়ানোতে) অনেকগুলো বোতাম বা "কি" (Key) থাকে, কিন্তু সেগুলো কোনো তালা খুলতে পারে না।',
  },
  {
    id: 'bn-gl-8',
    category: 'Googly / Logic',
    question: 'আজ সোমবার হলে ৬২ দিন পর কী বার হবে?',
    options: ['মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'রবিবার'],
    correctIndex: 3,
    explanation:
      '৬২ কে ৭ দিয়ে ভাগ করলে ৮টি পূর্ণ সপ্তাহ এবং ভাগশেষ ৬ দিন থাকে। সোমবার থেকে ৬ দিন পর গুনলে রবিবার হয়।',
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

/**
 * Normalizes and hashes a question string consistently on client & server
 * to reliably detect duplicates across quiz sessions.
 */
export function hashQuestionText(text: string): string {
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash + normalized.charCodeAt(i)) | 0;
  }
  return `q${(hash >>> 0).toString(36)}`;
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
    const merged = Array.from(new Set([...items, ...existing])).slice(0, 120);
    localStorage.setItem(RECENT_IDS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
}

export function randomizeQuestionOptions(item: ExamQuestion): ExamQuestion {
  const indexed = item.options.map((text, idx) => ({
    text,
    isCorrect: idx === item.correctIndex,
  }));
  const mixed = shuffle(indexed);
  const newCorrectIndex = Math.max(0, mixed.findIndex((x) => x.isCorrect));
  return {
    ...item,
    options: [mixed[0].text, mixed[1].text, mixed[2].text, mixed[3].text],
    correctIndex: newCorrectIndex,
  };
}

function toExamQuestion(item: RawQuizItem, courseId: string): ExamQuestion {
  return randomizeQuestionOptions({
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    courseId,
    category: item.category,
    question: item.question,
    options: item.options,
    correctIndex: item.correctIndex,
    points: 10,
    explanation: item.explanation,
  });
}

/**
 * Picks unique replacement fallback questions for a given category,
 * avoiding any hash already in `excludeHashes`.
 */
export function pickReplacementFallbackQuestions(
  language: QuizLanguage,
  courseId: string,
  category: QuizCategory,
  count: number,
  excludeHashes: Set<string>
): ExamQuestion[] {
  const bank = language === 'bn' ? BENGALI_QUIZ_BANK : ENGLISH_QUIZ_BANK;
  const inCat = shuffle(bank.filter((q) => q.category === category));
  const unseen = inCat.filter((q) => !excludeHashes.has(hashQuestionText(q.question)));
  const pool = unseen.length >= count ? unseen : [...unseen, ...shuffle(bank.filter((q) => !excludeHashes.has(hashQuestionText(q.question))))];
  const fallbackPool = pool.length >= count ? pool : [...pool, ...inCat];

  const picked: ExamQuestion[] = [];
  for (const item of fallbackPool) {
    if (picked.length >= count) break;
    const h = hashQuestionText(item.question);
    if (picked.some((p) => hashQuestionText(p.question) === h)) continue;
    excludeHashes.add(h);
    picked.push(toExamQuestion(item, courseId));
  }
  return picked;
}

/**
 * Generates a balanced, randomized 15-question fallback quiz across the 5 exact topics:
 *  - 3 Basic Computer
 *  - 3 Computer Hardware
 *  - 3 MS Office
 *  - 3 General Knowledge
 *  - 3 Googly / Logic
 * Strictly avoids previously seen hashes where possible.
 */
export function buildFallback15Quiz(
  language: QuizLanguage,
  courseId: string,
  seenHashes: Set<string> = new Set()
): ExamQuestion[] {
  const bank = language === 'bn' ? BENGALI_QUIZ_BANK : ENGLISH_QUIZ_BANK;
  const recentIds = new Set(readRecentQuizHistory());

  const quotas: Array<{ category: QuizCategory; count: number }> = [
    { category: 'Basic Computer', count: 3 },
    { category: 'Computer Hardware', count: 3 },
    { category: 'MS Office', count: 3 },
    { category: 'General Knowledge', count: 3 },
    { category: 'Googly / Logic', count: 3 },
  ];

  const picked: RawQuizItem[] = [];
  const usedHashes = new Set<string>(seenHashes);

  quotas.forEach(({ category, count }) => {
    const allInCat = bank.filter((q) => q.category === category);
    const fresh = shuffle(
      allInCat.filter(
        (q) => !usedHashes.has(hashQuestionText(q.question)) && !recentIds.has(q.id)
      )
    );
    const notHashed = shuffle(
      allInCat.filter(
        (q) =>
          !usedHashes.has(hashQuestionText(q.question)) &&
          !fresh.some((f) => f.id === q.id)
      )
    );
    const remainder = shuffle(
      allInCat.filter(
        (q) =>
          !fresh.some((f) => f.id === q.id) &&
          !notHashed.some((n) => n.id === q.id)
      )
    );
    const selected = [...fresh, ...notHashed, ...remainder].slice(0, count);
    selected.forEach((s) => usedHashes.add(hashQuestionText(s.question)));
    picked.push(...selected);
  });

  recordRecentQuizHistory(picked.map((p) => p.id));
  return shuffle(picked).map((item) => toExamQuestion(item, courseId));
}
