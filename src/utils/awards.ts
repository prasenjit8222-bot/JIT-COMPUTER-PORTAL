import { AppData, Student } from '../types';
import {
  calculateCourseFeeSummary,
  calculateStudentPaymentSummary,
  formatMonthKey,
  getMonthKey,
  isRegularStudentPaidForMonth,
} from './helpers';

export type AwardType = 'year' | 'month';

export interface ExamStats {
  totalScored: number;
  totalMaxPoints: number;
  averagePercentage: number;
  examCount: number;
}

export interface RankedStudentEntry {
  rank: 1 | 2;
  awardType: AwardType;
  awardKey: string; // e.g., "year_2026" or "month_2026-12"
  periodLabel: string; // e.g., "2026" or "December 2026"
  awardTitle: string; // "Student of the Year" | "Student of the Month"
  student: Student;
  courseName: string;
  courseCode: string;
  points: number;
  averagePercentage: number;
  examCount: number;
  dueCount: number;
  isPaymentRegular: boolean; // True when fees are up to date (0 Due)
  paymentBonus: number;
  combinedScore: number;
}

export interface HallOfFameResult {
  yearKey: string;
  yearLabel: string;
  monthKey: string;
  monthLabel: string;
  studentOfTheYear: RankedStudentEntry[];
  studentOfTheMonth: RankedStudentEntry[];
}

export function getAwardKey(awardType: AwardType, periodKey: string): string {
  return `${awardType}_${periodKey}`;
}

/**
 * Calculates accurate exam stats strictly from completed exam history:
 * averagePercentage = (totalScored / totalMaxPoints) * 100
 */
export function calculateExamStats(
  student: Student,
  periodPrefix?: string
): ExamStats {
  const history = Array.isArray(student.examHistory) ? student.examHistory : [];
  const relevant = periodPrefix
    ? history.filter((ex) => (ex.submittedAt || '').startsWith(periodPrefix))
    : history;

  let totalScored = 0;
  let totalMaxPoints = 0;

  relevant.forEach((ex) => {
    const score = Number.isFinite(Number(ex.score)) ? Math.max(0, Number(ex.score)) : 0;
    const maxScore = Number.isFinite(Number(ex.maxScore)) ? Math.max(0, Number(ex.maxScore)) : 0;
    totalScored += score;
    totalMaxPoints += maxScore;
  });

  const averagePercentage =
    totalMaxPoints > 0 ? Math.round((totalScored / totalMaxPoints) * 100) : 0;

  return {
    totalScored,
    totalMaxPoints,
    averagePercentage,
    examCount: relevant.length,
  };
}

/**
 * Checks whether a student's fees are paid up-to-date for a given period.
 */
function evaluatePaymentRegularity(
  student: Student,
  awardType: AwardType,
  monthKey: string
): { dueCount: number; isPaymentRegular: boolean; paymentBonus: number } {
  if (student.studentType === 'Regular') {
    const summary = calculateStudentPaymentSummary(student);
    const paidThisMonth = isRegularStudentPaidForMonth(student, monthKey);
    const dueCount = awardType === 'month' ? (paidThisMonth ? 0 : Math.max(1, summary.dueCount)) : summary.dueCount;
    const isRegular = awardType === 'month' ? paidThisMonth && summary.dueCount === 0 : summary.dueCount === 0;
    const paymentBonus = isRegular
      ? 100
      : paidThisMonth
      ? 60
      : summary.paidMonthKeys.length > 0
      ? 25
      : 0;
    return { dueCount, isPaymentRegular: isRegular, paymentBonus };
  }

  // Course student
  const cs = calculateCourseFeeSummary(student);
  const dueCount = cs.dueBalance > 0 ? 1 : 0;
  const isRegular = cs.totalCourseFee > 0 ? cs.dueBalance <= 0 && cs.totalPaid > 0 : cs.totalPaid > 0;
  const ratio =
    cs.totalCourseFee > 0 ? Math.min(1, Math.max(0, cs.totalPaid / cs.totalCourseFee)) : 0;
  const paymentBonus = isRegular ? 100 : Math.round(ratio * 60);
  return { dueCount, isPaymentRegular: isRegular, paymentBonus };
}

/**
 * Formats full month label like "December 2026"
 */
export function formatFullMonthLabel(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return formatMonthKey(monthKey);
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  if (Number.isNaN(y) || Number.isNaN(m) || m < 0 || m > 11) return monthKey;
  return new Date(y, m, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Fair Ranking Formula (Tests + Payments):
 *   combinedScore = examPoints + (averagePercentage * 2) + paymentBonus (up to +100 for 0 Due)
 * Computes Top 2 for Student of the Year and Top 2 for Student of the Month.
 */
export function computeHallOfFame(data: AppData, referenceDate = new Date()): HallOfFameResult {
  const yearKey = String(referenceDate.getFullYear());
  const monthKey = getMonthKey(referenceDate);
  const monthLabel = formatFullMonthLabel(monthKey);

  const courseById = new Map(data.courses.map((c) => [c.id, c]));

  const buildRanking = (
    awardType: AwardType,
    periodKey: string,
    periodLabel: string
  ): RankedStudentEntry[] => {
    const eligible = data.students.filter((st) => {
      if (st.approvalStatus !== 'Approved') return false;
      if (awardType === 'month') return st.courseStatus === 'Active';
      return st.courseStatus === 'Active' || st.courseStatus === 'Completed';
    });

    const scored = eligible.map((student) => {
      const stats = calculateExamStats(student, periodKey);
      // Fallback to all-time points/history for Student of the Year only if student has examPoints stored without matching year entries
      const effectivePoints =
        awardType === 'year' && stats.examCount === 0 && student.examPoints > 0 && (student.examHistory?.length || 0) === 0
          ? student.examPoints
          : stats.totalScored;
      const effectivePct = stats.averagePercentage;

      const pay = evaluatePaymentRegularity(student, awardType, monthKey);
      const combinedScore = effectivePoints + effectivePct * 2 + pay.paymentBonus;
      const course = courseById.get(student.courseId);

      return {
        student,
        courseName: course?.name || 'Computer Training',
        courseCode: course?.code || 'JIT',
        points: effectivePoints,
        averagePercentage: effectivePct,
        examCount: stats.examCount,
        dueCount: pay.dueCount,
        isPaymentRegular: pay.isPaymentRegular,
        paymentBonus: pay.paymentBonus,
        combinedScore,
        awardType,
        awardKey: getAwardKey(awardType, periodKey),
        periodLabel,
        awardTitle:
          awardType === 'year' ? 'Student of the Year' : 'Student of the Month',
      };
    });

    // Only rank students who have at least some merit signal (exam activity OR paid up-to-date)
    const qualified = scored.filter(
      (entry) => entry.examCount > 0 || entry.points > 0 || entry.isPaymentRegular
    );

    const pool = qualified.length > 0 ? qualified : scored;

    pool.sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.averagePercentage !== a.averagePercentage) {
        return b.averagePercentage - a.averagePercentage;
      }
      if (b.points !== a.points) return b.points - a.points;
      if (a.dueCount !== b.dueCount) return a.dueCount - b.dueCount;
      return a.student.name.localeCompare(b.student.name);
    });

    return pool.slice(0, 2).map((item, idx) => ({
      ...item,
      rank: (idx + 1) as 1 | 2,
    }));
  };

  return {
    yearKey,
    yearLabel: yearKey,
    monthKey,
    monthLabel,
    studentOfTheYear: buildRanking('year', yearKey, yearKey),
    studentOfTheMonth: buildRanking('month', monthKey, monthLabel),
  };
}

/**
 * Returns any current Hall of Fame awards earned by a specific student.
 */
export function getAwardsForStudent(
  data: AppData,
  studentId: string,
  referenceDate = new Date()
): RankedStudentEntry[] {
  const hof = computeHallOfFame(data, referenceDate);
  const awards: RankedStudentEntry[] = [];

  const yearMatch = hof.studentOfTheYear.find((e) => e.student.id === studentId);
  if (yearMatch) awards.push(yearMatch);

  const monthMatch = hof.studentOfTheMonth.find((e) => e.student.id === studentId);
  if (monthMatch) awards.push(monthMatch);

  return awards;
}
