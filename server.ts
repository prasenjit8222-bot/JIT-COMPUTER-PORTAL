import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

type QuizCategory =
  | 'Basic Computer'
  | 'Computer Hardware'
  | 'MS Office'
  | 'General Knowledge'
  | 'Googly / Logic';

interface GeneratedQuestionRaw {
  category?: unknown;
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  explanation?: unknown;
}

interface CleanQuestion {
  id: string;
  courseId: string;
  category: QuizCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
  explanation: string;
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function hashQuestionText(text: string): string {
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

const STOP_WORDS = new Set([
  'which', 'what', 'when', 'where', 'who', 'whom', 'whose', 'why', 'how',
  'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'to', 'for',
  'a', 'an', 'and', 'or', 'by', 'from', 'with', 'used', 'following', 'below',
  'into', 'that', 'this', 'does', 'can', 'will', 'not', 'its', 'has', 'have',
  'কোন', 'কোনটি', 'কী', 'কি', 'কেন', 'কোথায়', 'কবে', 'কে', 'এবং', 'বা',
  'এর', 'থেকে', 'জন্য', 'হয়', 'করা', 'একটি', 'নিচের',
]);

function extractTokens(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return new Set(words);
}

function isTooSimilar(candidate: string, existingSnippets: string[]): boolean {
  const candTokens = extractTokens(candidate);
  if (candTokens.size < 3) return false;
  for (const prev of existingSnippets) {
    const prevTokens = extractTokens(prev);
    if (prevTokens.size < 3) continue;
    let overlap = 0;
    candTokens.forEach((t) => {
      if (prevTokens.has(t)) overlap += 1;
    });
    const minLen = Math.min(candTokens.size, prevTokens.size);
    if (minLen >= 3 && overlap / minLen >= 0.7) {
      return true;
    }
  }
  return false;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomizeOptions(q: CleanQuestion): CleanQuestion {
  const indexed = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  const mixed = shuffle(indexed);
  const newCorrectIndex = Math.max(
    0,
    mixed.findIndex((x) => x.isCorrect)
  );
  return {
    ...q,
    options: [mixed[0].text, mixed[1].text, mixed[2].text, mixed[3].text],
    correctIndex: newCorrectIndex,
  };
}

function normalizeCategory(raw: unknown, fallbackIdx: number): QuizCategory {
  if (typeof raw === 'string') {
    const lower = raw.toLowerCase();
    if (
      lower.includes('hardware') ||
      lower.includes('motherboard') ||
      lower.includes('smps') ||
      lower.includes('bios') ||
      lower.includes('cmos') ||
      lower.includes('ssd') ||
      lower.includes('hdd') ||
      lower.includes('port') ||
      lower.includes('hdmi') ||
      lower.includes('sata') ||
      lower.includes('pcie') ||
      lower.includes('peripheral') ||
      lower.includes('gpu') ||
      lower.includes('power supply')
    ) {
      return 'Computer Hardware';
    }
    if (
      lower.includes('office') ||
      lower.includes('word') ||
      lower.includes('excel') ||
      lower.includes('powerpoint')
    ) {
      return 'MS Office';
    }
    if (
      lower.includes('basic') ||
      lower.includes('computer') ||
      lower.includes('os')
    ) {
      return 'Basic Computer';
    }
    if (
      lower.includes('googly') ||
      lower.includes('logic') ||
      lower.includes('reason') ||
      lower.includes('puzzle') ||
      lower.includes('riddle')
    ) {
      return 'Googly / Logic';
    }
    if (
      lower.includes('gk') ||
      lower.includes('general') ||
      lower.includes('knowledge')
    ) {
      return 'General Knowledge';
    }
  }
  if (fallbackIdx < 3) return 'Basic Computer';
  if (fallbackIdx < 6) return 'Computer Hardware';
  if (fallbackIdx < 9) return 'MS Office';
  if (fallbackIdx < 12) return 'General Knowledge';
  return 'Googly / Logic';
}

const QUIZ_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: [
          'Basic Computer',
          'Computer Hardware',
          'MS Office',
          'General Knowledge',
          'Googly / Logic',
        ],
      },
      question: {
        type: 'string',
        description:
          'Clear MCQ question written strictly in the requested language.',
      },
      options: {
        type: 'array',
        items: { type: 'string' },
        description: 'Exactly 4 distinct MCQ options in the requested language.',
      },
      correctIndex: {
        type: 'integer',
        description:
          '0-based index (0, 1, 2, or 3) of the single correct option.',
      },
      explanation: {
        type: 'string',
        description:
          'Clear 1–2 sentence explanation of WHY the correct answer is right, written strictly in the exact requested language (English or বাংলা).',
      },
    },
    required: ['category', 'question', 'options', 'correctIndex', 'explanation'],
  },
};

function sanitizeBatch(
  parsed: unknown,
  nonce: string,
  courseId: string,
  language: 'en' | 'bn',
  seenHashes: Set<string>,
  seenSnippets: string[]
): CleanQuestion[] {
  if (!Array.isArray(parsed)) return [];
  const results: CleanQuestion[] = [];
  const defaultExplanationPrefix =
    language === 'bn' ? 'সঠিক উত্তর: ' : 'Correct answer: ';

  (parsed as GeneratedQuestionRaw[]).forEach((item, idx) => {
    const question =
      typeof item?.question === 'string' ? item.question.trim() : '';
    const optsRaw = Array.isArray(item?.options) ? item.options : [];
    const options = optsRaw
      .slice(0, 4)
      .map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '').trim()));
    const rawIdx = Number(item?.correctIndex);
    const correctIndex =
      Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0;

    if (!question || options.length !== 4 || options.some((o) => !o)) {
      return;
    }

    const qHash = hashQuestionText(question);
    if (seenHashes.has(qHash) || isTooSimilar(question, seenSnippets)) {
      return;
    }
    seenHashes.add(qHash);
    seenSnippets.push(question.slice(0, 120));

    const rawExp =
      typeof item?.explanation === 'string' ? item.explanation.trim() : '';
    const explanation =
      rawExp || `${defaultExplanationPrefix}${options[correctIndex]}.`;

    results.push(
      randomizeOptions({
        id: `ai-${nonce}-${idx}-${results.length}`,
        courseId,
        category: normalizeCategory(item.category, idx),
        question,
        options: [options[0], options[1], options[2], options[3]],
        correctIndex,
        points: 10,
        explanation,
      })
    );
  });

  return results;
}

async function generateBatchFromGemini(params: {
  language: 'en' | 'bn';
  courseName: string;
  count: number;
  distributionNote: string;
  avoidQuestions: string[];
  nonce: string;
}): Promise<unknown> {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const languageInstruction =
    params.language === 'bn'
      ? 'STRICT LANGUAGE RULE: Write EVERY question, ALL 4 options, and EVERY explanation strictly in clear, natural Bengali (বাংলা script). Keep only standard computer shortcuts/acronyms like Ctrl+C, RAM, CPU, MS Excel, PDF in English where natural. Keep the `category` JSON field strictly as the exact English enum string.'
      : 'STRICT LANGUAGE RULE: Write EVERY question, ALL 4 options, and EVERY explanation strictly in clear, simple English suitable for Indian computer institute students.';

  const avoidBlock =
    params.avoidQuestions.length > 0
      ? `\nCRITICAL ANTI-REPEAT RULE — Do NOT repeat, translate, or closely paraphrase ANY of these previously asked questions:\n- ${params.avoidQuestions.join('\n- ')}`
      : '';

  const subtopicLenses = [
    'Focus on intermediate practical concepts, less common shortcuts, and surprising everyday facts.',
    'Focus on troubleshooting, real office scenarios, modern hardware ports, and clever lateral-thinking puzzles.',
    'Focus on foundational terminology, Excel functions, West Bengal & India current facts, and number logic.',
    'Focus on storage architectures, BIOS/UEFI, PowerPoint/Word mastery, science GK, and tricky wordplay riddles.',
  ];
  const lens = subtopicLenses[Math.floor(Math.random() * subtopicLenses.length)];

  const prompt = [
    `Generate exactly ${params.count} brand-new, unique, unambiguous multiple-choice questions (MCQs) for a student enrolled in "${params.courseName}" at JIT Computer Training Institute (West Bengal, India).`,
    `Session random seed: ${params.nonce}. ${lens}`,
    params.distributionNote,
    `Every question MUST include a short, easy-to-understand 1–2 sentence "explanation" explaining WHY the correct answer is right, written in the exact same chosen language.`,
    `Ensure each question has EXACTLY 4 distinct options and ONLY 1 factually correct answer with accurate 0-based correctIndex (0, 1, 2, or 3).`,
    languageInstruction,
    avoidBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are an experienced Indian computer institute examiner. Return strictly a valid JSON array of unique MCQs matching the provided JSON schema with 100% factual accuracy and clear 1–2 sentence explanations.',
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: QUIZ_SCHEMA,
    },
    store: false,
  });

  const rawText = (interaction.output_text || '').trim();
  if (!rawText) {
    throw new Error('Empty response received from Gemini API.');
  }
  return JSON.parse(rawText) as unknown;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/generate-quiz', async (req, res) => {
    try {
      if (!ai || !process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const language = req.body?.language === 'bn' ? 'bn' : 'en';
      const courseId =
        typeof req.body?.courseId === 'string' && req.body.courseId.trim()
          ? req.body.courseId.trim()
          : 'general';
      const courseName =
        typeof req.body?.courseName === 'string' && req.body.courseName.trim()
          ? req.body.courseName.trim().slice(0, 80)
          : 'Computer Training';
      const avoidQuestions = Array.isArray(req.body?.avoidQuestions)
        ? req.body.avoidQuestions
            .filter(
              (q: unknown): q is string =>
                typeof q === 'string' && q.trim().length > 0
            )
            .slice(0, 60)
        : [];
      const seenSnippets = [...avoidQuestions];
      const avoidHashes = new Set<string>(
        Array.isArray(req.body?.avoidHashes)
          ? req.body.avoidHashes.filter(
              (h: unknown): h is string =>
                typeof h === 'string' && h.trim().length > 0
            )
          : []
      );
      avoidQuestions.forEach((snippet: string) => {
        avoidHashes.add(hashQuestionText(snippet));
      });

      const clientSeed =
        typeof req.body?.randomSeed === 'string' && req.body.randomSeed.trim()
          ? req.body.randomSeed.trim().slice(0, 32)
          : Math.random().toString(36).slice(2, 8);
      const nonce = `${clientSeed}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      // Primary generation: 15 fresh questions across 5 exact topics (3 each)
      const rawBatch = await generateBatchFromGemini({
        language,
        courseName,
        count: 15,
        distributionNote: [
          'Exact category distribution (total = 15):',
          '- 3 questions with category "Basic Computer" (operating systems, files, internet, cyber safety, number systems, software)',
          '- 3 questions with category "Computer Hardware" (CPU, RAM, Motherboard, SSD/HDD, Ports like HDMI/VGA/RJ-45, SMPS, BIOS, CMOS, Peripherals, cooling)',
          '- 3 questions with category "MS Office" (MS Word, MS Excel formulas/functions, MS PowerPoint shortcuts/views)',
          '- 3 questions with category "General Knowledge" (India, West Bengal, science, geography, inventions, technology)',
          '- 3 questions with category "Googly / Logic" (fun tricky riddles, lateral-thinking googly questions, number series, logical reasoning)',
        ].join('\n'),
        avoidQuestions,
        nonce,
      });

      const collected = sanitizeBatch(
        rawBatch,
        nonce,
        courseId,
        language,
        avoidHashes,
        seenSnippets
      );

      // Strict anti-repeat top-up if any duplicates were filtered out
      if (collected.length < 15) {
        const missingCount = 15 - collected.length;
        const catCounts: Record<QuizCategory, number> = {
          'Basic Computer': 0,
          'Computer Hardware': 0,
          'MS Office': 0,
          'General Knowledge': 0,
          'Googly / Logic': 0,
        };
        collected.forEach((q) => {
          catCounts[q.category] += 1;
        });
        const targets: Record<QuizCategory, number> = {
          'Basic Computer': 3,
          'Computer Hardware': 3,
          'MS Office': 3,
          'General Knowledge': 3,
          'Googly / Logic': 3,
        };
        const missingLines = (Object.keys(targets) as QuizCategory[])
          .map((cat) => {
            const need = Math.max(0, targets[cat] - catCounts[cat]);
            return need > 0 ? `- ${need} questions with category "${cat}"` : '';
          })
          .filter(Boolean);

        const topUpAvoid = [
          ...collected.map((q) => q.question.slice(0, 120)),
          ...avoidQuestions,
        ].slice(0, 65);

        const topUpRaw = await generateBatchFromGemini({
          language,
          courseName,
          count: missingCount,
          distributionNote:
            missingLines.length > 0
              ? `Exact category distribution (total = ${missingCount}):\n${missingLines.join('\n')}`
              : `Generate ${missingCount} mixed questions across Basic Computer, Computer Hardware, MS Office, General Knowledge, and Googly / Logic.`,
          avoidQuestions: topUpAvoid,
          nonce: `${nonce}-topup`,
        });

        const extras = sanitizeBatch(
          topUpRaw,
          `${nonce}-topup`,
          courseId,
          language,
          avoidHashes,
          seenSnippets
        );
        collected.push(...extras);
      }

      if (collected.length === 0) {
        res.status(502).json({
          error: 'Could not generate unique questions from Gemini API.',
        });
        return;
      }

      const finalQuestions = shuffle(collected.slice(0, 15));
      res.json({ questions: finalQuestions, source: 'ai', language });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to generate quiz questions.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JIT Students Portal server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
