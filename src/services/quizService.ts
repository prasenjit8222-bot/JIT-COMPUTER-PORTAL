import { ExamQuestion, QuizLanguage } from '../types';
import { buildFallback15Quiz } from '../data/dynamicQuizBank';

const RECENT_TEXT_KEY = 'jit_recent_quiz_texts_v1';

function readRecentQuestionTexts(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_TEXT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function recordRecentQuestionTexts(questions: ExamQuestion[]): void {
  try {
    const existing = readRecentQuestionTexts();
    const added = questions.map((q) => q.question.slice(0, 100));
    const merged = Array.from(new Set([...added, ...existing])).slice(0, 30);
    localStorage.setItem(RECENT_TEXT_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

export interface GeneratedQuizResult {
  questions: ExamQuestion[];
  source: 'ai' | 'bank';
  language: QuizLanguage;
}

/**
 * Requests 15 fresh, unique MCQs in English or Bengali (বাংলা) from the server-side
 * Gemini API endpoint (/api/generate-quiz). If offline or unavailable, seamlessly serves
 * 15 randomized, non-repeating questions from the curated bilingual fallback bank.
 */
export async function generateDynamic15Quiz(params: {
  language: QuizLanguage;
  courseId: string;
  courseName?: string;
}): Promise<GeneratedQuizResult> {
  const { language, courseId, courseName } = params;
  const avoidQuestions = readRecentQuestionTexts();

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);
    const response = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language,
        courseId,
        courseName: courseName || 'Computer Training',
        avoidQuestions,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (response.ok) {
      const payload = (await response.json()) as {
        questions?: ExamQuestion[];
        source?: 'ai';
      };
      if (Array.isArray(payload.questions) && payload.questions.length === 15) {
        recordRecentQuestionTexts(payload.questions);
        return {
          questions: payload.questions,
          source: 'ai',
          language,
        };
      }
    }
  } catch {
    // Network/timeout/API unavailable — fall back gracefully to the rich bilingual randomized pool
  }

  const fallback = buildFallback15Quiz(language, courseId);
  recordRecentQuestionTexts(fallback);
  return {
    questions: fallback,
    source: 'bank',
    language,
  };
}
