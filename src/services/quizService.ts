import {
  CustomQuestion,
  ExamQuestion,
  QuizCategory,
  QuizLanguage,
} from '../types';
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
      400
    );
    const nextSnippets = Array.from(
      new Set([...snippets, ...current.snippets])
    ).slice(0, 60);
    localStorage.setItem(
      getLocalSeenKey(studentId),
      JSON.stringify({ hashes: nextHashes, snippets: nextSnippets })
    );
  } catch {
    // ignore storage errors
  }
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

function selectBalancedCustomQuestions(
  pool: CustomQuestion[],
  maxPick: number
): CustomQuestion[] {
  if (pool.length === 0 || maxPick <= 0) return [];
  const shuffledPool = shuffle(pool);
  const buckets = new Map<QuizCategory, CustomQuestion[]>();
  shuffledPool.forEach((q) => {
    const list = buckets.get(q.category) || [];
    list.push(q);
    buckets.set(q.category, list);
  });

  const picked: CustomQuestion[] = [];
  const categories = shuffle(Array.from(buckets.keys()));
  let added = true;
  while (picked.length < maxPick && added) {
    added = false;
    for (const cat of categories) {
      if (picked.length >= maxPick) break;
      const list = buckets.get(cat);
      if (list && list.length > 0) {
        picked.push(list.shift()!);
        added = true;
      }
    }
  }
  return picked;
}

const BENGALI_CHAR_REGEX = /[\u0980-\u09FF]/;

function hasBengali(text?: string): boolean {
  return typeof text === 'string' && BENGALI_CHAR_REGEX.test(text);
}

function needsLanguageTranslation(
  custom: CustomQuestion,
  language: QuizLanguage
): boolean {
  if (language === 'en') {
    if (!custom.questionEn?.trim() || hasBengali(custom.questionEn)) return true;
    if (
      !Array.isArray(custom.optionsEn) ||
      custom.optionsEn.length !== 4 ||
      custom.optionsEn.some((opt) => !opt?.trim() || hasBengali(opt))
    ) {
      return true;
    }
    if (!custom.explanationEn?.trim() || hasBengali(custom.explanationEn)) {
      return true;
    }
    return false;
  }

  // language === 'bn'
  if (!custom.questionBn?.trim() || !hasBengali(custom.questionBn)) return true;
  if (
    !Array.isArray(custom.optionsBn) ||
    custom.optionsBn.length !== 4 ||
    custom.optionsBn.some((opt) => !opt?.trim())
  ) {
    return true;
  }
  if (!custom.explanationBn?.trim() || !hasBengali(custom.explanationBn)) {
    return true;
  }
  return false;
}

export interface TranslatedQuestionPatch {
  id: string;
  patch: Partial<
    Pick<
      CustomQuestion,
      | 'questionEn'
      | 'optionsEn'
      | 'explanationEn'
      | 'questionBn'
      | 'optionsBn'
      | 'explanationBn'
    >
  >;
}

async function translateCustomQuestionsIfNeeded(
  picked: CustomQuestion[],
  language: QuizLanguage
): Promise<{
  ready: CustomQuestion[];
  patches: TranslatedQuestionPatch[];
}> {
  const ready: CustomQuestion[] = [];
  const toTranslate: CustomQuestion[] = [];

  picked.forEach((cq) => {
    if (needsLanguageTranslation(cq, language)) {
      toTranslate.push(cq);
    } else {
      ready.push(cq);
    }
  });

  if (toTranslate.length === 0) {
    return { ready, patches: [] };
  }

  const patches: TranslatedQuestionPatch[] = [];

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);
    const items = toTranslate.map((cq) => {
      const useBnAsSource = language === 'en';
      const sourceQuestion = useBnAsSource
        ? cq.questionBn || cq.questionEn
        : cq.questionEn || cq.questionBn;
      const sourceOptions = useBnAsSource
        ? Array.isArray(cq.optionsBn) && cq.optionsBn.length === 4 && cq.optionsBn.every(Boolean)
          ? cq.optionsBn
          : cq.optionsEn
        : Array.isArray(cq.optionsEn) && cq.optionsEn.length === 4 && cq.optionsEn.every(Boolean)
          ? cq.optionsEn
          : cq.optionsBn;
      const sourceExp = useBnAsSource
        ? cq.explanationBn || cq.explanationEn
        : cq.explanationEn || cq.explanationBn;
      return {
        id: cq.id,
        question: sourceQuestion,
        options: sourceOptions,
        correctIndex: cq.correctIndex,
        explanation: sourceExp,
      };
    });

    const response = await fetch('/api/translate-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLanguage: language, items }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (response.ok) {
      const payload = (await response.json()) as {
        translations?: Array<{
          id: string;
          question: string;
          options: [string, string, string, string];
          explanation: string;
        }>;
      };
      const byId = new Map(
        (Array.isArray(payload.translations) ? payload.translations : []).map((t) => [
          t.id,
          t,
        ])
      );

      toTranslate.forEach((cq) => {
        const translated = byId.get(cq.id);
        if (!translated) return;
        const patch: TranslatedQuestionPatch['patch'] =
          language === 'en'
            ? {
                questionEn: translated.question,
                optionsEn: translated.options,
                explanationEn: translated.explanation,
              }
            : {
                questionBn: translated.question,
                optionsBn: translated.options,
                explanationBn: translated.explanation,
              };
        const updated: CustomQuestion = { ...cq, ...patch };
        if (!needsLanguageTranslation(updated, language)) {
          ready.push(updated);
          patches.push({ id: cq.id, patch });
        }
      });
    }
  } catch {
    // If translation API is unreachable, omit wrong-language items so zero language mixing occurs.
  }

  return { ready, patches };
}

function customToExamQuestion(
  custom: CustomQuestion,
  language: QuizLanguage,
  courseId: string
): ExamQuestion {
  const useBn = language === 'bn';
  const questionText = useBn ? custom.questionBn : custom.questionEn;
  const rawOptions = useBn ? custom.optionsBn : custom.optionsEn;
  const safeIndex =
    Number.isInteger(custom.correctIndex) &&
    custom.correctIndex >= 0 &&
    custom.correctIndex <= 3
      ? custom.correctIndex
      : 0;
  const explanationText =
    (useBn ? custom.explanationBn : custom.explanationEn)?.trim() ||
    `${useBn ? 'সঠিক উত্তর: ' : 'Correct answer: '}${rawOptions[safeIndex]}.`;

  return randomizeQuestionOptions({
    id: `custom-${custom.id}`,
    courseId,
    category: custom.category,
    question: questionText,
    options: [rawOptions[0], rawOptions[1], rawOptions[2], rawOptions[3]],
    correctIndex: safeIndex,
    points: 10,
    explanation: explanationText,
  });
}

export interface GeneratedQuizResult {
  questions: ExamQuestion[];
  source: 'ai' | 'bank';
  language: QuizLanguage;
  newHashes: string[];
  newSnippets: string[];
  newSeenQuestionIds: string[];
  customPoolReset: boolean;
  customCount: number;
}

/**
 * Generates 15 brand-new, unique MCQs in English or Bengali (বাংলা) with explanations.
 * - Hybrid Engine: mixes fresh unseen questions from Admin's Firestore `customQuestions` bank
 *   (skipping IDs already in `seenQuestionIds` until the pool is exhausted) with fresh
 *   dynamically generated Gemini AI questions across all 5 topics.
 * - Shuffles both question order and A/B/C/D option order on every attempt.
 */
export async function generateDynamic15Quiz(params: {
  studentId: string;
  language: QuizLanguage;
  courseId: string;
  courseName?: string;
  firestoreSeenHashes?: string[];
  firestoreSeenSnippets?: string[];
  customQuestions?: CustomQuestion[];
  seenQuestionIds?: string[];
  onTranslatedQuestions?: (patches: TranslatedQuestionPatch[]) => void;
}): Promise<GeneratedQuizResult> {
  const {
    studentId,
    language,
    courseId,
    courseName,
    firestoreSeenHashes = [],
    firestoreSeenSnippets = [],
    customQuestions = [],
    seenQuestionIds = [],
    onTranslatedQuestions,
  } = params;

  const localSeen = readLocalSeen(studentId);
  const mergedHashes = Array.from(
    new Set([...firestoreSeenHashes, ...localSeen.hashes])
  ).slice(0, 400);
  const mergedSnippets = Array.from(
    new Set([...firestoreSeenSnippets, ...localSeen.snippets])
  ).slice(0, 60);
  const seenHashSet = new Set<string>(mergedHashes);
  const randomSeed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const defaultExpPrefix =
    language === 'bn' ? 'সঠিক উত্তর: ' : 'Correct answer: ';

  // 1. Pick fresh unseen Admin customQuestions (up to 7 per 15-question hybrid quiz)
  const validCustom = customQuestions.filter(
    (q) =>
      q &&
      typeof q.id === 'string' &&
      (Boolean(q.questionEn) || Boolean(q.questionBn)) &&
      ((Array.isArray(q.optionsEn) && q.optionsEn.length === 4) ||
        (Array.isArray(q.optionsBn) && q.optionsBn.length === 4))
  );
  const seenIdSet = new Set<string>(seenQuestionIds);
  const unseenCustom = validCustom.filter((q) => !seenIdSet.has(q.id));
  const customPoolReset = validCustom.length > 0 && unseenCustom.length === 0;
  const candidatePool = customPoolReset ? validCustom : unseenCustom;
  const pickedCustomRaw = selectBalancedCustomQuestions(
    candidatePool,
    Math.min(7, candidatePool.length)
  );

  // Translate any picked custom question missing the student's chosen language BEFORE display
  const { ready: readyCustomRaw, patches: translationPatches } =
    await translateCustomQuestionsIfNeeded(pickedCustomRaw, language);
  if (translationPatches.length > 0) {
    onTranslatedQuestions?.(translationPatches);
  }

  const selectedCustomExams: ExamQuestion[] = readyCustomRaw.map((cq) =>
    customToExamQuestion(cq, language, courseId)
  );
  const newSeenQuestionIds = readyCustomRaw.map((cq) => cq.id);

  // Track chosen custom questions so live AI never duplicates them
  const batchSeen = new Set<string>(seenHashSet);
  const batchSnippets = [...mergedSnippets];
  selectedCustomExams.forEach((q) => {
    batchSeen.add(hashQuestionText(q.question));
    batchSnippets.unshift(q.question.slice(0, 110));
  });
  const apiAvoidHashes = Array.from(batchSeen).slice(0, 400);
  const apiAvoidSnippets = Array.from(new Set(batchSnippets)).slice(0, 60);

  const remainingNeed = Math.max(0, 15 - selectedCustomExams.length);
  const collected: ExamQuestion[] = [...selectedCustomExams];
  let usedAi = false;

  // 2. Fetch fresh dynamically generated AI questions for remaining slots
  if (remainingNeed > 0) {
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
          count: remainingNeed,
          avoidQuestions: apiAvoidSnippets,
          avoidHashes: apiAvoidHashes,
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
          usedAi = true;
          payload.questions.forEach((raw) => {
            if (collected.length >= 15) return;
            if (!raw?.question || !Array.isArray(raw.options) || raw.options.length !== 4) {
              return;
            }
            const h = hashQuestionText(raw.question);
            if (batchSeen.has(h) || isTooSimilar(raw.question, batchSnippets)) return;
            batchSeen.add(h);
            batchSnippets.push(raw.question.slice(0, 110));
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
            // Enforce strict single-language purity on AI-generated questions too
            if (language === 'en') {
              if (
                hasBengali(raw.question) ||
                raw.options.some((o) => hasBengali(o)) ||
                hasBengali(explanation)
              ) {
                return;
              }
            } else if (!hasBengali(raw.question) || !hasBengali(explanation)) {
              return;
            }
            collected.push(
              randomizeQuestionOptions({
                ...raw,
                correctIndex: safeIndex,
                points: 10,
                explanation,
              })
            );
          });
        }
      }
    } catch {
      // Offline / timeout / API unavailable — fall back seamlessly to randomized bilingual bank
    }
  }

  // 3. Auto-fill any remaining slots up to 15 from randomized bilingual fallback bank
  if (collected.length < 15) {
    if (selectedCustomExams.length === 0 && !usedAi) {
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
        newSeenQuestionIds,
        customPoolReset,
        customCount: 0,
      };
    }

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
    collected.forEach((q) => {
      const cat = q.category || 'Basic Computer';
      existingCats[cat] += 1;
    });

    for (const { category, count } of targets) {
      if (collected.length >= 15) break;
      const need = Math.min(15 - collected.length, Math.max(0, count - existingCats[category]));
      if (need > 0) {
        collected.push(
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

    if (collected.length < 15) {
      collected.push(
        ...pickReplacementFallbackQuestions(
          language,
          courseId,
          'Basic Computer',
          15 - collected.length,
          batchSeen
        )
      );
    }
  }

  const finalQuestions = shuffle(collected.slice(0, 15));
  const newHashes = finalQuestions.map((q) => hashQuestionText(q.question));
  const newSnippets = finalQuestions.map((q) => q.question.slice(0, 110));
  saveLocalSeen(studentId, newHashes, newSnippets);

  return {
    questions: finalQuestions,
    source: usedAi ? 'ai' : 'bank',
    language,
    newHashes,
    newSnippets,
    newSeenQuestionIds,
    customPoolReset,
    customCount: selectedCustomExams.length,
  };
}
