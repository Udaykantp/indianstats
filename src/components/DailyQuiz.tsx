import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Lightbulb,
  Maximize2,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';

export interface DailyQuizQuestion {
  id: string;
  topic: 'Indian Polity' | 'General Knowledge';
  subtopic: string;
  examTag: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface DailyQuizSet {
  id: string;
  label: string;
  title: string;
  questions: DailyQuizQuestion[];
}

export const DAILY_QUIZ_SETS: DailyQuizSet[] = [
  {
    id: 'set-1',
    label: 'S1',
    title: 'Polity & Core GK',
    questions: [
      {
        id: 'dq1',
        topic: 'Indian Polity',
        subtopic: 'Constitutional Bodies',
        examTag: 'UPSC · SSC CGL',
        question:
          'Which Article of the Indian Constitution provides for the establishment of the Finance Commission?',
        options: ['Article 263', 'Article 280', 'Article 315', 'Article 324'],
        correctIndex: 1,
        explanation:
          'Article 280 empowers the President of India to constitute a Finance Commission every five years to recommend tax distribution between the Union and the States.',
      },
      {
        id: 'dq2',
        topic: 'Indian Polity',
        subtopic: 'Fundamental Duties',
        examTag: 'SSC CGL · BPSC',
        question:
          'Fundamental Duties were added to the Indian Constitution on the recommendation of which committee?',
        options: [
          'Sarkaria Commission',
          'Swaran Singh Committee',
          'Balwant Rai Mehta Committee',
          'Punchhi Commission',
        ],
        correctIndex: 1,
        explanation:
          'The 42nd Constitutional Amendment Act (1976) inserted Part IV-A (Article 51A) based on the recommendations of the Swaran Singh Committee.',
      },
      {
        id: 'dq3',
        topic: 'General Knowledge',
        subtopic: 'Modern History',
        examTag: 'RRB NTPC · UP Police',
        question:
          'Who presided over the historic 1929 Lahore Session of the Indian National Congress?',
        options: [
          'Mahatma Gandhi',
          'Subhas Chandra Bose',
          'Jawaharlal Nehru',
          'Sardar Vallabhbhai Patel',
        ],
        correctIndex: 2,
        explanation:
          'Jawaharlal Nehru presided over the 1929 Lahore Session, where the Congress adopted the Purna Swaraj (Complete Independence) resolution.',
      },
      {
        id: 'dq4',
        topic: 'General Knowledge',
        subtopic: 'Indian Geography',
        examTag: 'NDA · State PSC',
        question: 'Which river is widely known as the "Dakshin Ganga" (Ganga of the South)?',
        options: ['Krishna', 'Kaveri', 'Godavari', 'Narmada'],
        correctIndex: 2,
        explanation:
          'Originating at Trimbakeshwar in Maharashtra, the Godavari is the longest river in Peninsular India and is called the Dakshin Ganga.',
      },
      {
        id: 'dq5',
        topic: 'General Knowledge',
        subtopic: 'Static GK',
        examTag: 'UP Police · DSSSB',
        question:
          'Where is the headquarters of the Indian Space Research Organisation (ISRO) located?',
        options: ['Sriharikota', 'Bengaluru', 'Thiruvananthapuram', 'Hyderabad'],
        correctIndex: 1,
        explanation:
          'ISRO is headquartered at Antariksh Bhavan in Bengaluru, Karnataka, while its primary launchpad is at Sriharikota.',
      },
    ],
  },
  {
    id: 'set-2',
    label: 'S2',
    title: 'Constitution & India GK',
    questions: [
      {
        id: 'dq6',
        topic: 'Indian Polity',
        subtopic: 'Schedules of Constitution',
        examTag: 'UPSC · State PSC',
        question:
          'Which Schedule of the Indian Constitution lists the official languages recognized by the Republic of India?',
        options: ['Sixth Schedule', 'Seventh Schedule', 'Eighth Schedule', 'Tenth Schedule'],
        correctIndex: 2,
        explanation:
          'The Eighth Schedule originally listed 14 languages and currently recognizes 22 official languages of India.',
      },
      {
        id: 'dq7',
        topic: 'Indian Polity',
        subtopic: 'Union Parliament',
        examTag: 'SSC CHSL · RRB',
        question:
          'What is the minimum age required to become a Member of the Lok Sabha in India?',
        options: ['21 years', '25 years', '30 years', '35 years'],
        correctIndex: 1,
        explanation:
          'Under Article 84 of the Constitution, a candidate must be at least 25 years old to contest Lok Sabha elections (and 30 years for Rajya Sabha).',
      },
      {
        id: 'dq8',
        topic: 'General Knowledge',
        subtopic: 'Indian Geography',
        examTag: 'UPSC · Railway',
        question: 'Which Indian state has the longest coastline?',
        options: ['Maharashtra', 'Andhra Pradesh', 'Tamil Nadu', 'Gujarat'],
        correctIndex: 3,
        explanation:
          'Gujarat has the longest coastline among Indian states, stretching roughly 1,600 km along the Arabian Sea.',
      },
      {
        id: 'dq9',
        topic: 'General Knowledge',
        subtopic: 'General Science',
        examTag: 'SSC CHSL · Railway',
        question:
          'Which vitamin is primarily responsible for blood clotting in the human body?',
        options: ['Vitamin A', 'Vitamin C', 'Vitamin D', 'Vitamin K'],
        correctIndex: 3,
        explanation:
          'Vitamin K is essential for synthesizing prothrombin and other clotting factors in the liver.',
      },
      {
        id: 'dq10',
        topic: 'General Knowledge',
        subtopic: 'Modern History',
        examTag: 'BPSC · UPPSC',
        question: 'In which year did Mahatma Gandhi lead the Dandi March (Salt Satyagraha)?',
        options: ['1920', '1928', '1930', '1942'],
        correctIndex: 2,
        explanation:
          'Mahatma Gandhi launched the 24-day Dandi March from Sabarmati Ashram to Dandi in March–April 1930 to protest the British salt tax.',
      },
    ],
  },
  {
    id: 'set-3',
    label: 'S3',
    title: 'Rights, Parliament & GK',
    questions: [
      {
        id: 'dq11',
        topic: 'Indian Polity',
        subtopic: 'Fundamental Rights',
        examTag: 'UPSC · PCS-J',
        question:
          'Which Article did Dr. B. R. Ambedkar describe as the "Heart and Soul of the Indian Constitution"?',
        options: ['Article 14', 'Article 19', 'Article 21', 'Article 32'],
        correctIndex: 3,
        explanation:
          'Article 32 guarantees the Right to Constitutional Remedies, enabling citizens to move the Supreme Court directly for the enforcement of Fundamental Rights.',
      },
      {
        id: 'dq12',
        topic: 'Indian Polity',
        subtopic: 'Parliamentary Procedure',
        examTag: 'SSC CGL · CDS',
        question:
          'Who presides over a Joint Sitting of both Houses of Parliament in India?',
        options: [
          'President of India',
          'Chairman of Rajya Sabha',
          'Speaker of Lok Sabha',
          'Prime Minister of India',
        ],
        correctIndex: 2,
        explanation:
          'While the President summons a Joint Sitting under Article 108, the Speaker of the Lok Sabha presides over it under Article 118(4).',
      },
      {
        id: 'dq13',
        topic: 'General Knowledge',
        subtopic: 'Indian Economy',
        examTag: 'IBPS PO · RBI Grade B',
        question: 'Who serves as the ex-officio Chairperson of NITI Aayog?',
        options: [
          'Union Finance Minister',
          'Prime Minister of India',
          'Governor of RBI',
          'President of India',
        ],
        correctIndex: 1,
        explanation:
          'The Prime Minister of India is the ex-officio Chairperson of NITI Aayog, which replaced the Planning Commission in January 2015.',
      },
      {
        id: 'dq14',
        topic: 'General Knowledge',
        subtopic: 'Wildlife & Geography',
        examTag: 'CDS · SSC CHSL',
        question:
          'Kaziranga National Park, renowned for the one-horned rhinoceros, is situated in which state?',
        options: ['West Bengal', 'Assam', 'Arunachal Pradesh', 'Odisha'],
        correctIndex: 1,
        explanation:
          'Kaziranga National Park is a UNESCO World Heritage Site spread across the Golaghat and Nagaon districts of Assam.',
      },
      {
        id: 'dq15',
        topic: 'General Knowledge',
        subtopic: 'National Symbols',
        examTag: 'RRB NTPC · SSC GD',
        question:
          'The State Emblem of India is adapted from the Lion Capital of Ashoka located at which historical site?',
        options: ['Sanchi', 'Sarnath', 'Bodh Gaya', 'Vaishali'],
        correctIndex: 1,
        explanation:
          'India adopted the Lion Capital of Ashoka at Sarnath (Uttar Pradesh) as its National Emblem on 26 January 1950.',
      },
    ],
  },
];

interface DailyQuizProps {
  variant?: 'embedded' | 'page';
  className?: string;
}

export const DailyQuiz: React.FC<DailyQuizProps> = ({
  variant = 'embedded',
  className = '',
}) => {
  const { language, addStudyLog, pushToast } = usePortal();

  const [setIndex, setSetIndex] = useState<number>(0);
  const [qIndex, setQIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    Array(DAILY_QUIZ_SETS[0].questions.length).fill(null)
  );
  const [completed, setCompleted] = useState<boolean>(false);
  const [loggedScore, setLoggedScore] = useState<boolean>(false);
  const [savingScore, setSavingScore] = useState<boolean>(false);

  const activeQuizSet = DAILY_QUIZ_SETS[setIndex % DAILY_QUIZ_SETS.length];
  const questions = activeQuizSet.questions;
  const currentQ = questions[qIndex];
  const selectedOption = answers[qIndex] ?? null;

  const answeredCount = useMemo(
    () => answers.filter((a) => a !== null).length,
    [answers]
  );

  const correctCount = useMemo(
    () =>
      answers.reduce<number>(
        (sum, ans, idx) =>
          ans !== null && ans === questions[idx]?.correctIndex ? sum + 1 : sum,
        0
      ),
    [answers, questions]
  );

  const wrongCount = answeredCount - correctCount;
  const accuracyPct = Math.round((correctCount / questions.length) * 100);
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - accuracyPct / 100);

  const handleSelectAnswer = (optionIdx: number) => {
    if (selectedOption !== null) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = optionIdx;
      return next;
    });
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 < questions.length) {
      setQIndex((i) => i + 1);
    } else {
      setCompleted(true);
    }
  };

  const handleSwitchSet = (nextIdx: number) => {
    const safeIdx = nextIdx % DAILY_QUIZ_SETS.length;
    setSetIndex(safeIdx);
    setQIndex(0);
    setAnswers(Array(DAILY_QUIZ_SETS[safeIdx].questions.length).fill(null));
    setCompleted(false);
    setLoggedScore(false);
  };

  const handleResetQuiz = (nextSet = false) => {
    const targetIdx = nextSet ? (setIndex + 1) % DAILY_QUIZ_SETS.length : setIndex;
    handleSwitchSet(targetIdx);
  };

  const handleLogQuizToAnalytics = async () => {
    if (loggedScore || savingScore) return;
    setSavingScore(true);
    try {
      await addStudyLog({
        date: new Date().toISOString().slice(0, 10),
        category: 'SSC',
        studyMinutes: 10,
        mockScore: accuracyPct,
        activityType: 'mock_test',
        note: `Daily Polity & GK Quiz Set ${setIndex + 1} (${correctCount}/${questions.length} correct)`,
      });
      setLoggedScore(true);
      pushToast(
        'Quiz score saved',
        `Logged ${correctCount}/${questions.length} (${accuracyPct}%) to Study Analytics.`,
        'info'
      );
    } catch {
      pushToast('Could not save score', 'Please try again in a moment.', 'alert');
    } finally {
      setSavingScore(false);
    }
  };

  const headingQuiz =
    language === 'hi'
      ? 'दैनिक भारतीय राजव्यवस्था व सामान्य ज्ञान क्विज़'
      : language === 'mr'
        ? 'दैनिक भारतीय राज्यघटना व सामान्य ज्ञान प्रश्नमंजुषा'
        : 'Daily Quiz · Polity & GK';

  const cardBody = (
    <div
      className={`min-w-0 flex flex-col rounded-[22px] border border-indigo-200/85 dark:border-indigo-950/75 bg-white dark:bg-[#11161D] shadow-sm overflow-hidden ${className}`}
    >
      {/* Inset Concentric Rounded Gradient Header */}
      <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
        <div className="relative overflow-hidden rounded-[14px] bg-gradient-to-br from-[#1E3A8A] via-[#172554] to-[#0F172A] dark:from-[#1D4ED8] dark:via-[#1E3A8A] dark:to-[#0F172A] px-4 py-3.5 text-white ring-1 ring-inset ring-white/20 shadow-xs">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.13] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-sky-300/15 blur-2xl"
          />

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0 mt-0.5">
                <BookOpenCheck className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-sky-200/95 truncate">
                  Daily Practice · Set {setIndex + 1} · {activeQuizSet.title}
                </p>
                <h2 className="mt-0.5 font-display text-base sm:text-[17px] font-extrabold tracking-tight text-white leading-snug">
                  {headingQuiz}
                </h2>
              </div>
            </div>

            {/* Interactive Set Switcher */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                role="group"
                aria-label="Select Daily Quiz Set"
                className="inline-flex items-center gap-0.5 rounded-lg bg-black/25 ring-1 ring-inset ring-white/15 p-0.5"
              >
                {DAILY_QUIZ_SETS.map((quizSet, idx) => {
                  const active = idx === setIndex;
                  return (
                    <button
                      key={quizSet.id}
                      type="button"
                      onClick={() => handleSwitchSet(idx)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-[#172554] shadow-xs'
                          : 'text-white/80 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {quizSet.label}
                    </button>
                  );
                })}
              </div>

              {variant === 'embedded' && (
                <Link
                  to="/daily-quiz"
                  title="Open full-page Daily Quiz"
                  aria-label="Open full-page Daily Quiz"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 ring-1 ring-inset ring-white/15 text-white/90 hover:text-white transition-colors shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>

          {/* Clickable 5-Question Progress Strip */}
          <div
            className="relative mt-3.5 grid grid-cols-5 gap-1.5"
            role="navigation"
            aria-label="Daily Quiz Question Progress"
          >
            {questions.map((q, idx) => {
              const ans = answers[idx];
              const isAnswered = ans !== null;
              const isCorrectAns = isAnswered && ans === q.correctIndex;
              const isCurrent = !completed && idx === qIndex;

              let stepStyle =
                'bg-white/10 text-white/75 border-white/15 hover:bg-white/15';
              if (isCurrent) {
                stepStyle =
                  'bg-white text-[#172554] border-white shadow-xs font-bold';
              } else if (isAnswered && isCorrectAns) {
                stepStyle =
                  'bg-emerald-500/25 text-emerald-100 border-emerald-400/45 hover:bg-emerald-500/35';
              } else if (isAnswered && !isCorrectAns) {
                stepStyle =
                  'bg-rose-500/25 text-rose-100 border-rose-400/45 hover:bg-rose-500/35';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCompleted(false);
                    setQIndex(idx);
                  }}
                  aria-label={`Question ${idx + 1}${
                    isAnswered ? (isCorrectAns ? ' (Correct)' : ' (Incorrect)') : ''
                  }`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`h-7 rounded-lg border text-[11px] font-mono-tabular font-semibold inline-flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer ${stepStyle}`}
                >
                  <span>0{idx + 1}</span>
                  {isAnswered && isCorrectAns && (
                    <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  {isAnswered && !isCorrectAns && (
                    <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quiz Stage / Summary Body */}
      <div className="px-5 py-4 flex-1 flex flex-col justify-between gap-4">
        {!completed ? (
          <div className="space-y-3.5">
            {/* Unboxed Question Metadata */}
            <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
              <p className="truncate">
                <span className="font-semibold text-[#1E3A8A] dark:text-indigo-300">
                  {currentQ.topic}
                </span>
                <span aria-hidden="true"> · </span>
                <span>{currentQ.subtopic}</span>
                <span aria-hidden="true"> · </span>
                <span>{currentQ.examTag}</span>
              </p>
              <span className="font-mono-tabular font-semibold text-stone-600 dark:text-stone-300 whitespace-nowrap shrink-0">
                Q{qIndex + 1}/{questions.length}
              </span>
            </div>

            {/* Question Stem */}
            <p className="text-[15px] sm:text-base font-semibold text-stone-950 dark:text-stone-50 leading-relaxed">
              {currentQ.question}
            </p>

            {/* Multiple-Choice Options */}
            <div className="space-y-2">
              {currentQ.options.map((opt, idx) => {
                const isPicked = selectedOption === idx;
                const isCorrect = idx === currentQ.correctIndex;
                const revealed = selectedOption !== null;

                let cardState =
                  'border-stone-200/90 dark:border-stone-800 bg-[#FAF8F4]/70 dark:bg-[#161C26]/70 text-stone-900 dark:text-stone-100 hover:border-indigo-400/80 dark:hover:border-indigo-500/70 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 hover:translate-x-0.5';
                let keyCapState =
                  'bg-white dark:bg-[#11161D] border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 group-hover/opt:border-indigo-400 group-hover/opt:text-[#1E3A8A] dark:group-hover/opt:text-indigo-300';

                if (revealed && isCorrect) {
                  cardState =
                    'border-emerald-500/80 bg-emerald-50/85 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100 font-medium';
                  keyCapState = 'bg-emerald-600 border-emerald-600 text-white';
                } else if (revealed && isPicked && !isCorrect) {
                  cardState =
                    'border-rose-500/80 bg-rose-50/85 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100';
                  keyCapState = 'bg-rose-600 border-rose-600 text-white';
                } else if (revealed) {
                  cardState =
                    'border-stone-200/60 dark:border-stone-800/60 bg-stone-50/50 dark:bg-[#11161D] text-stone-400 dark:text-stone-500 opacity-75';
                  keyCapState =
                    'bg-stone-100 dark:bg-stone-900 border-stone-200/70 dark:border-stone-800 text-stone-400 dark:text-stone-600';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={revealed}
                    onClick={() => handleSelectAnswer(idx)}
                    className={`group/opt w-full text-left px-3 py-2.5 min-h-[46px] rounded-xl border text-[13px] sm:text-sm transform-gpu transition-all duration-150 ease-out flex items-center justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${cardState} ${
                      revealed ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border text-[11px] font-mono-tabular font-bold transition-colors shrink-0 ${keyCapState}`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </span>

                    {revealed && isCorrect && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    )}
                    {revealed && isPicked && !isCorrect && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Incorrect</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Explanation After Answering */}
            {selectedOption !== null && (
              <div
                role="region"
                aria-label="Answer explanation"
                className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/55 dark:bg-indigo-950/25 px-3.5 py-3 text-xs sm:text-[13px] text-stone-700 dark:text-stone-300 leading-relaxed"
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#1E3A8A] dark:text-indigo-300 mb-1">
                  <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Explanation</span>
                </p>
                <p>{currentQ.explanation}</p>
              </div>
            )}
          </div>
        ) : (
          /* Score Summary View */
          <div className="flex-1 flex flex-col items-center justify-center text-center py-3 space-y-4">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg
                className="w-24 h-24 -rotate-90"
                viewBox="0 0 92 92"
                aria-hidden="true"
              >
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-stone-200/80 dark:text-stone-800"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className={
                    accuracyPct >= 60
                      ? 'text-emerald-600 dark:text-emerald-400 transition-all duration-300'
                      : 'text-[#1E3A8A] dark:text-indigo-400 transition-all duration-300'
                  }
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold font-mono-tabular text-stone-950 dark:text-white leading-none">
                  {accuracyPct}%
                </span>
                <span className="mt-0.5 text-[10px] font-medium text-stone-500 dark:text-stone-400">
                  Accuracy
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#1E3A8A] dark:text-indigo-300">
                Set {setIndex + 1} Complete · {activeQuizSet.title}
              </p>
              <p className="mt-1 text-base font-bold text-stone-950 dark:text-white">
                {correctCount} of {questions.length} answers correct
              </p>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
                {correctCount} Correct · {wrongCount} Incorrect · Click 01–05 above to review
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={loggedScore || savingScore}
                onClick={() => void handleLogQuizToAnalytics()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172554] dark:bg-indigo-600 dark:hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white transform-gpu transition-all duration-150 hover:scale-[1.03] active:scale-[0.98] disabled:opacity-55 disabled:hover:scale-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {loggedScore
                    ? 'Saved to Analytics'
                    : savingScore
                      ? 'Saving...'
                      : 'Save to Analytics'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleResetQuiz(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161C26] hover:border-[#1E3A8A] dark:hover:border-indigo-400 px-3.5 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 transform-gpu transition-all duration-150 hover:scale-[1.03] active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Try Set {((setIndex + 1) % DAILY_QUIZ_SETS.length) + 1}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Score Tracking & Navigation Footer */}
      <div className="border-t border-indigo-100/90 dark:border-indigo-950/60 bg-indigo-50/45 dark:bg-indigo-950/15 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-indigo-900/85 dark:text-indigo-200/85 font-mono-tabular font-medium min-w-0">
          <span>
            Score {correctCount}/{questions.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{answeredCount} answered</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={() => handleResetQuiz(false)}
              title="Restart this set"
              aria-label="Restart this quiz set"
              className="inline-flex items-center justify-center rounded-lg border border-indigo-200/90 dark:border-indigo-800/70 bg-white dark:bg-indigo-950/45 p-1.5 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {!completed ? (
            <button
              type="button"
              disabled={selectedOption === null}
              onClick={handleNextQuestion}
              className="group/next inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] hover:bg-[#172554] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white px-3.5 py-1.5 text-xs font-semibold transform-gpu transition-all duration-150 ease-out hover:scale-[1.03] active:scale-[0.98] disabled:opacity-40 disabled:hover:scale-100 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>
                {qIndex + 1 === questions.length ? 'View Result' : 'Next Question'}
              </span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover/next:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleResetQuiz(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200/90 dark:border-indigo-800/70 bg-white dark:bg-indigo-950/45 hover:bg-[#1E3A8A] hover:border-[#1E3A8A] hover:text-white dark:hover:bg-indigo-600 dark:hover:border-indigo-500 text-indigo-800 dark:text-indigo-200 px-3 py-1.5 text-xs font-semibold transform-gpu transition-all duration-150 ease-out hover:scale-[1.03] active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Retry Set {setIndex + 1}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === 'page') {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-[#1E3A8A] dark:hover:text-indigo-300 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
          <p className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
            {DAILY_QUIZ_SETS.length} Curated Sets · 5 Questions Each
          </p>
        </div>

        {cardBody}
      </div>
    );
  }

  return cardBody;
};
