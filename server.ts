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

const VALID_CATEGORIES = [
  'Basic Computer',
  'MS Office',
  'General Knowledge',
  'Googly / Logic',
] as const;

type QuizCategory = (typeof VALID_CATEGORIES)[number];

interface GeneratedQuestionRaw {
  category?: unknown;
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  explanation?: unknown;
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function normalizeCategory(raw: unknown, fallbackIdx: number): QuizCategory {
  if (typeof raw === 'string') {
    const lower = raw.toLowerCase();
    if (lower.includes('office') || lower.includes('word') || lower.includes('excel') || lower.includes('powerpoint')) {
      return 'MS Office';
    }
    if (lower.includes('basic') || lower.includes('computer') || lower.includes('hardware') || lower.includes('os')) {
      return 'Basic Computer';
    }
    if (lower.includes('googly') || lower.includes('logic') || lower.includes('reason') || lower.includes('puzzle') || lower.includes('riddle')) {
      return 'Googly / Logic';
    }
    if (lower.includes('gk') || lower.includes('general') || lower.includes('knowledge')) {
      return 'General Knowledge';
    }
  }
  if (fallbackIdx < 4) return 'Basic Computer';
  if (fallbackIdx < 8) return 'MS Office';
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
          'MS Office',
          'General Knowledge',
          'Googly / Logic',
        ],
      },
      question: {
        type: 'string',
        description: 'Clear MCQ question written strictly in the requested language.',
      },
      options: {
        type: 'array',
        items: { type: 'string' },
        description: 'Exactly 4 distinct MCQ options in the requested language.',
      },
      correctIndex: {
        type: 'integer',
        description: '0-based index (0, 1, 2, or 3) of the single correct option.',
      },
      explanation: {
        type: 'string',
        description: 'Brief 1-sentence explanation of the correct answer in the requested language.',
      },
    },
    required: ['category', 'question', 'options', 'correctIndex'],
  },
};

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
      const courseName =
        typeof req.body?.courseName === 'string' && req.body.courseName.trim()
          ? req.body.courseName.trim().slice(0, 80)
          : 'Computer Training';
      const avoidQuestions = Array.isArray(req.body?.avoidQuestions)
        ? req.body.avoidQuestions
            .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
            .slice(0, 20)
        : [];
      const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const languageInstruction =
        language === 'bn'
          ? 'STRICT LANGUAGE RULE: Write EVERY question, ALL 4 options, and explanation strictly in clear, natural Bengali (বাংলা script). Only keep standard computer shortcuts/acronyms like Ctrl+C, RAM, CPU, MS Excel, PDF in English where natural. Keep the `category` JSON field strictly as the exact English enum string.'
          : 'STRICT LANGUAGE RULE: Write EVERY question, ALL 4 options, and explanation strictly in clear, simple English suitable for Indian computer institute students.';

      const avoidBlock =
        avoidQuestions.length > 0
          ? `\nDo NOT repeat or closely paraphrase any of these recently asked questions:\n- ${avoidQuestions.join('\n- ')}`
          : '';

      const prompt = [
        `Generate exactly 15 fresh, unique, unambiguous multiple-choice questions (MCQs) for a student enrolled in "${courseName}" at JIT Computer Training Institute (West Bengal, India).`,
        `Session variation seed: ${nonce} — pick novel topics, shortcuts, formulas, GK facts, and clever brain teasers every time.`,
        `Exact category distribution (total = 15):`,
        `- 4 questions with category "Basic Computer" (hardware, memory, OS, internet, file formats, shortcuts, networking)`,
        `- 4 questions with category "MS Office" (MS Word, MS Excel formulas/functions, MS PowerPoint shortcuts/views)`,
        `- 4 questions with category "General Knowledge" (India, West Bengal, science, geography, inventions, technology)`,
        `- 3 questions with category "Googly / Logic" (fun tricky riddles, lateral-thinking googly questions, number series, logical reasoning)`,
        `Difficulty: friendly to moderate so students enjoy learning and feel challenged.`,
        `Ensure each question has EXACTLY 4 distinct options and ONLY 1 factually correct answer with accurate 0-based correctIndex (0, 1, 2, or 3). Vary correctIndex evenly across 0, 1, 2, and 3.`,
        languageInstruction,
        avoidBlock,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an experienced Indian computer institute examiner. Return strictly a valid JSON array of 15 MCQs matching the provided JSON schema with 100% factual accuracy.',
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
        res.status(502).json({ error: 'Empty response received from Gemini API.' });
        return;
      }

      const parsed = JSON.parse(rawText) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        res.status(502).json({ error: 'Invalid quiz format returned from Gemini API.' });
        return;
      }

      const sanitized = (parsed as GeneratedQuestionRaw[])
        .slice(0, 15)
        .map((item, idx) => {
          const question = typeof item?.question === 'string' ? item.question.trim() : '';
          const optsRaw = Array.isArray(item?.options) ? item.options : [];
          const options = optsRaw
            .slice(0, 4)
            .map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '').trim()));
          const rawIdx = Number(item?.correctIndex);
          const correctIndex =
            Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0;

          if (!question || options.length !== 4 || options.some((o) => !o)) {
            return null;
          }

          return {
            id: `ai-${nonce}-${idx}`,
            courseId: typeof req.body?.courseId === 'string' ? req.body.courseId : 'general',
            category: normalizeCategory(item.category, idx),
            question,
            options: [options[0], options[1], options[2], options[3]],
            correctIndex,
            points: 10,
            explanation:
              typeof item?.explanation === 'string' ? item.explanation.trim() : undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (sanitized.length < 15) {
        res.status(502).json({
          error: `Expected 15 valid questions from Gemini API, received ${sanitized.length}.`,
        });
        return;
      }

      res.json({ questions: sanitized, source: 'ai', language });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate quiz questions.';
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
