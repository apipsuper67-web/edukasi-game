import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, RefreshCw, XCircle } from 'lucide-react';
import { HERO_PROFILES } from '../game/assets';
import type { ActiveQuizPrompt } from '../game/types';

interface QuizModalProps {
  prompt: ActiveQuizPrompt;
  onSubmitAnswer: (selectedIndex: number) => {
    correct: boolean;
    pointsAwarded: number;
    specialtyBonus: boolean;
    isGameOver: boolean;
  };
  onTryFreshQuestion: () => void;
  onCloseAfterResult: () => void;
}

export function QuizModal({
  prompt,
  onSubmitAnswer,
  onTryFreshQuestion,
  onCloseAfterResult,
}: QuizModalProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [result, setResult] = useState<{
    correct: boolean;
    pointsAwarded: number;
    specialtyBonus: boolean;
    isGameOver: boolean;
  } | null>(null);

  const hero = HERO_PROFILES[prompt.heroId];
  const { question } = prompt;

  // Reset modal selection state cleanly whenever the pedestal swaps to a brand-new question
  useEffect(() => {
    setSelected(null);
    setShowHint(false);
    setResult(null);
  }, [prompt.question.id, prompt.question.prompt]);

  const handleChoose = (idx: number) => {
    if (result) return;
    setSelected(idx);
    const res = onSubmitAnswer(idx);
    setResult(res);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (result) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!result.correct && !result.isGameOver) {
            onTryFreshQuestion();
          } else {
            onCloseAfterResult();
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onCloseAfterResult();
        }
        return;
      }
      if (e.key === '1') handleChoose(0);
      else if (e.key === '2') handleChoose(1);
      else if (e.key === '3') handleChoose(2);
      else if (e.key === '4') handleChoose(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/72"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl overflow-hidden">
        {/* Top Banner */}
        <div className="px-6 py-4 bg-[#18273e] text-white flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-amber-300">
              {question.topic} · Jenjang {question.grade} · Dijawab oleh P{prompt.playerSlot + 1} ({hero.name})
            </div>
            <h2 id="quiz-modal-title" className="font-display text-xl font-extrabold mt-0.5">
              Tantangan Kunci Eduverse
            </h2>
          </div>

          {prompt.hasSpecialtyBonus && (
            <span className="text-xs font-bold text-amber-200 whitespace-nowrap shrink-0">
              Bonus Ahli +25 Poin
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* Question Prompt */}
          <p
            data-testid="quiz-question-prompt"
            className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed"
          >
            {question.prompt}
          </p>

          {/* Options 1..4 (Always shuffled; never leaks old correct button on wrong attempt!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {question.options.map((opt, idx) => {
              const isPicked = selected === idx;
              const isCorrect = idx === question.correctIndex;
              let cardClass =
                'bg-white hover:bg-amber-50 border-slate-300 text-slate-900 cursor-pointer';

              if (result) {
                if (result.correct && isCorrect) {
                  cardClass = 'bg-emerald-50 border-emerald-600 text-emerald-950';
                } else if (!result.correct && isPicked) {
                  cardClass = 'bg-rose-50 border-rose-600 text-rose-950';
                } else {
                  cardClass = 'bg-slate-100 border-slate-200 text-slate-500';
                }
              }

              return (
                <button
                  key={`${question.id}-${idx}`}
                  type="button"
                  disabled={Boolean(result)}
                  onClick={() => handleChoose(idx)}
                  className={`p-3.5 rounded-xl border-2 text-left transition-colors flex items-start gap-3 ${cardClass}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-[#18273e] text-amber-100 font-mono-num text-sm font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm sm:text-base font-semibold leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>

          {/* Hint Disclosure (before answering) */}
          {!result && (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-800 hover:underline cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
                <span>{showHint ? 'Sembunyikan Petunjuk' : 'Butuh Petunjuk?'}</span>
              </button>
              <span className="text-xs text-slate-500">Pilih tombol 1–4 di keyboard atau klik jawaban</span>
            </div>
          )}

          {showHint && !result && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-950">
              <strong>Petunjuk:</strong> {question.hint}
            </div>
          )}

          {/* Result Feedback */}
          {result && (
            <div
              className={`p-4 rounded-xl border-2 space-y-2.5 ${
                result.correct
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                  : 'bg-rose-50 border-rose-500 text-rose-950'
              }`}
            >
              <div className="flex items-center gap-2 font-display font-extrabold text-base">
                {result.correct ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>
                      Tepat sekali! +{result.pointsAwarded} Poin &amp; +1 Kunci Emas
                      {result.specialtyBonus ? ' (Termasuk Bonus Ahli)' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
                    <span>
                      Kurang tepat (-1 Nyawa Tim). Soal &amp; urutan jawaban langsung diganti baru!
                    </span>
                  </>
                )}
              </div>

              {result.correct ? (
                <p className="text-sm leading-relaxed">{question.explanation}</p>
              ) : (
                <p className="text-sm leading-relaxed">
                  Agar adil dan makin menantang, pedestal ini sudah diacak ulang dengan soal baru.
                </p>
              )}

              <div className="pt-1 flex flex-wrap justify-end gap-2.5">
                {!result.correct && !result.isGameOver && (
                  <>
                    <button
                      type="button"
                      onClick={onCloseAfterResult}
                      className="px-4 py-2 rounded-xl font-semibold text-sm text-rose-900 hover:bg-rose-100 cursor-pointer"
                    >
                      Kembali ke Peta
                    </button>
                    <button
                      type="button"
                      onClick={onTryFreshQuestion}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm border-2 border-slate-900 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>Coba Soal Baru</span>
                    </button>
                  </>
                )}

                {(result.correct || result.isGameOver) && (
                  <button
                    type="button"
                    onClick={onCloseAfterResult}
                    className="px-5 py-2.5 rounded-xl bg-[#18273e] hover:bg-[#243a5c] text-amber-50 font-display font-bold text-sm cursor-pointer"
                  >
                    {result.isGameOver ? 'Lihat Ringkasan Misi' : 'Lanjutkan Petualangan'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
