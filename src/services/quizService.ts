import { ExamQuestion, QuizCategory, QuizLanguage } from '../types';
import {
  buildFallback15Quiz,
  hashQuestionText,
  pickReplacementFallbackQuestions,
  randomizeQuestionOptions,
} from '../data/dynamicQuizBank';

interface LocalSeenStore {
  hashes: string[];
  snippets: string[];
}

function getLocalSeenKey(studentId: string): string {
  return `jit_seen_quiz_${studentId || 'guest'}_v1`;
}

function readLocalSeen(studentId: string): LocalSeenStore {
  try {
    const raw = localStorage.getItem(getLocalSeenKey(studentId));
    if (!raw) return { hashes: [], snippets: [] };
    const parsed = JSON.parse(raw) as Partial<LocalSeenStore>;
    return {
      hashes: Array.isArray(parsed.hashes)
        ? parsed.hashes.filter((x) => typeof x === 'string')
        : [],
      snippets: Array.isArray(parsed.snippets)
        ? parsed.snippets.filter((x) => typeof x === 'string')
        : [],
    };
  } catch {
    return { hashes: [], snippets: [] };
  }
}

export function saveLocalSeen(
  studentId: string,
  hashes: string[],
  snippets: string[]
): void {
  try {
    const current = readLocalSeen(studentId);
    const nextHashes = Array.from(new Set([...hashes, ...current.hashes])).slice(
      0,
      300
    );
    const nextSnippets = Array.from(
      new Set([...snippets, ...current.snippets])
    ).slice(0, 40);
    localStorage.setItem(
      getLocalSeenKey(studentId),
      JSON.stringify({ hashes: nextHashes, snippets: nextSnippets })
    );
  } catch {
    // ignore storage errors
  }
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GeneratedQuizResult {
  questions: ExamQuestion[];
  source: 'ai' | 'bank';
  language: QuizLanguage;
  newHashes: string[];
  newSnippets: string[];
}

/**
 * Generates 15 brand-new, unique MCQs in English or Bengali (বাংলা) with explanations.
 * - Combines per-student seen history from Firebase Firestore + localStorage fallback.
 * - Passes recent snippets & hashes to /api/generate-quiz (Gemini API).
 * - Filters out any duplicate questions before display and auto-replaces them so no seen question repeats.
 * - Shuffles both question order and A/B/C/D option order on every attempt.
 */
export async function generateDynamic15Quiz(params: {
  studentId: string;
  language: QuizLanguage;
  courseId: string;
  courseName?: string;
  firestoreSeenHashes?: string[];
  firestoreSeenSnippets?: string[];
}): Promise<GeneratedQuizResult> {
  const {
    studentId,
    language,
    courseId,
    courseName,
    firestoreSeenHashes = [],
    firestoreSeenSnippets = [],
  } = params;

  const localSeen = readLocalSeen(studentId);
  const mergedHashes = Array.from(
    new Set([...firestoreSeenHashes, ...localSeen.hashes])
  ).slice(0, 350);
  const mergedSnippets = Array.from(
    new Set([...firestoreSeenSnippets, ...localSeen.snippets])
  ).slice(0, 50);
  const seenHashSet = new Set<string>(mergedHashes);
  const randomSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const defaultExpPrefix =
    language === 'bn' ? 'সঠিক উত্তর: ' : 'Correct answer: ';

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 32000);
    const response = await fetch('/api/generate-quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language,
        courseId,
        courseName: courseName || 'Computer Training',
        avoidQuestions: mergedSnippets,
        avoidHashes: mergedHashes,
        randomSeed,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (response.ok) {
      const payload = (await response.json()) as {
        questions?: ExamQuestion[];
        source?: 'ai';
      };
      if (Array.isArray(payload.questions) && payload.questions.length > 0) {
        const batchSeen = new Set<string>(seenHashSet);
        const deduped: ExamQuestion[] = [];

        payload.questions.forEach((raw) => {
          if (deduped.length >= 15) return;
          if (!raw?.question || !Array.isArray(raw.options) || raw.options.length !== 4) {
            return;
          }
          const h = hashQuestionText(raw.question);
          if (batchSeen.has(h)) return;
          batchSeen.add(h);
          const safeIndex =
            Number.isInteger(raw.correctIndex) &&
            raw.correctIndex >= 0 &&
            raw.correctIndex <= 3
              ? raw.correctIndex
              : 0;
          const explanation =
            typeof raw.explanation === 'string' && raw.explanation.trim()
              ? raw.explanation.trim()
              : `${defaultExpPrefix}${raw.options[safeIndex]}.`;
          deduped.push(
            randomizeQuestionOptions({
              ...raw,
              correctIndex: safeIndex,
              points: 10,
              explanation,
            })
          );
        });

        // Auto-replace any filtered duplicates so the student always gets exactly 15 unique questions
        if (deduped.length < 15) {
          const targets: Array<{ category: QuizCategory; count: number }> = [
            { category: 'Basic Computer', count: 3 },
            { category: 'Computer Hardware', count: 3 },
            { category: 'MS Office', count: 3 },
            { category: 'General Knowledge', count: 3 },
            { category: 'Googly / Logic', count: 3 },
          ];
          const existingCats: Record<QuizCategory, number> = {
            'Basic Computer': 0,
            'Computer Hardware': 0,
            'MS Office': 0,
            'General Knowledge': 0,
            'Googly / Logic': 0,
          };
          deduped.forEach((q) => {
            const cat = q.category || 'Basic Computer';
            existingCats[cat] += 1;
          });

          for (const { category, count } of targets) {
            if (deduped.length >= 15) break;
            const need = Math.min(15 - deduped.length, Math.max(0, count - existingCats[category]));
            if (need > 0) {
              deduped.push(
                ...pickReplacementFallbackQuestions(
                  language,
                  courseId,
                  category,
                  need,
                  batchSeen
                )
              );
            }
          }

          if (deduped.length < 15) {
            deduped.push(
              ...pickReplacementFallbackQuestions(
                language,
                courseId,
                'Basic Computer',
                15 - deduped.length,
                batchSeen
              )
            );
          }
        }

        const finalQuestions = shuffle(deduped.slice(0, 15));
        const newHashes = finalQuestions.map((q) => hashQuestionText(q.question));
        const newSnippets = finalQuestions.map((q) => q.question.slice(0, 110));
        saveLocalSeen(studentId, newHashes, newSnippets);

        return {
          questions: finalQuestions,
          source: 'ai',
          language,
          newHashes,
          newSnippets,
        };
      }
    }
  } catch {
    // Offline / timeout / API unavailable — fall back seamlessly to randomized bilingual bank
  }

  const fallback = buildFallback15Quiz(language, courseId, seenHashSet);
  const newHashes = fallback.map((q) => hashQuestionText(q.question));
  const newSnippets = fallback.map((q) => q.question.slice(0, 110));
  saveLocalSeen(studentId, newHashes, newSnippets);
  return {
    questions: fallback,
    source: 'bank',
    language,
    newHashes,
    newSnippets,
  };
}
