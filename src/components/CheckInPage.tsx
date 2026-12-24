import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Loader2,
} from 'lucide-react';
import {
  formatKoreanDate,
  formatLocalDate,
  formatLocalTime,
  submitCheckIn,
} from '../lib/sheetsApi';
import { SanctuaryMark } from './SanctuaryMark';

const HERO_YOUTH_IMAGE =
  '/src/assets/images/youth_worship_bright_1798035638235.jpg';

interface CheckInPageProps {
  configured: boolean;
  canWrite: boolean;
  loading: boolean;
  loadError: string | null;
  cells: string[];
  onCheckInComplete: () => Promise<void>;
}

export const CheckInPage: React.FC<CheckInPageProps> = ({
  configured,
  canWrite,
  loading,
  loadError,
  cells,
  onCheckInComplete,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const todayStr = formatLocalDate(now);
  const currentTimeStr = formatLocalTime(now);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const [selectedCell, setSelectedCell] = useState<string>('');
  const [nameInput, setNameInput] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (cells.length === 0) return;
    setSelectedCell((prev) => (prev && cells.includes(prev) ? prev : cells[0]));
  }, [cells]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedCell = selectedCell.trim();
    const trimmedName = nameInput.trim();

    if (!trimmedCell) {
      setSubmitError('소속 셀을 선택해 주세요.');
      return;
    }
    if (!trimmedName) {
      setSubmitError('본인 이름을 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCheckIn({
        cell: trimmedCell,
        name: trimmedName,
      });
      setCompleted(true);
      await onCheckInComplete();
    } catch (err: any) {
      setSubmitError(err?.message || '구글 시트에 출석을 기록하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[100svh] flex-col bg-[#F0F5FF] text-[#0F172A] lg:justify-center lg:px-8 lg:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden bg-[radial-gradient(ellipse_at_top_left,_rgba(56,189,248,0.22),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(37,99,235,0.14),_transparent_55%),radial-gradient(ellipse_at_top_right,_rgba(251,146,60,0.12),_transparent_48%)] lg:block"
      />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col lg:max-w-5xl lg:flex-none">
        {loadError && (
          <div
            role="alert"
            className="mx-4 mt-4 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 lg:mx-0 lg:mb-5 lg:mt-0"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
        )}

        <div className="flex flex-1 flex-col lg:grid lg:min-h-[610px] lg:grid-cols-12 lg:items-stretch lg:overflow-hidden lg:rounded-[32px] lg:border lg:border-[#DCE6FA] lg:bg-white lg:shadow-[0_30px_80px_-32px_rgba(37,99,235,0.24)]">
          {/* Top / Left Sunlit Youth Loft Photography Panel */}
          <div className="relative flex min-h-[38svh] flex-col justify-between overflow-hidden bg-[#1D4ED8] px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-12 sm:min-h-[40svh] sm:px-8 lg:col-span-5 lg:min-h-full lg:p-10">
            {!heroImgFailed ? (
              <img
                src={HERO_YOUTH_IMAGE}
                alt="푸른 하늘과 햇살이 가득한 청년부 모임 공간"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#0EA5E9]" />
            )}

            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0B1736]/88 via-[#0B1736]/30 to-[#0B1736]/20"
            />

            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/18 backdrop-blur-md">
                  <SanctuaryMark className="h-4 w-4 text-white" />
                </span>
                <span className="font-display text-base font-bold tracking-tight">
                  YOUTH CELL
                </span>
              </div>
              <span className="font-mono text-xs font-semibold text-white/95 tabular-nums lg:hidden">
                {currentTimeStr}
              </span>
            </div>

            <div className="relative z-10 mt-10">
              <p className="text-xs font-semibold tracking-wide text-[#93C5FD]">
                청년부 예배 · 셀 모임
              </p>
              <h2 className="mt-1.5 font-display text-[28px] font-bold leading-[1.24] tracking-tight text-white sm:text-[32px]">
                오늘도 반가워요,
                <br />
                함께 예배해요
              </h2>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/20 pt-4 text-xs font-medium text-white/85">
                <span>{formatKoreanDate(todayStr)}</span>
                <span className="hidden items-center gap-1.5 font-mono text-sm font-semibold text-white tabular-nums lg:inline-flex">
                  <Clock className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
                  {currentTimeStr}
                </span>
              </div>
            </div>
          </div>

          {/* Rising Crisp White Sheet (Mobile) / Right Modern Form Panel (Desktop) */}
          <section className="relative z-20 -mt-7 flex flex-1 flex-col justify-between rounded-t-[30px] bg-white px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-[0_-16px_36px_-18px_rgba(15,23,42,0.28)] sm:px-10 lg:col-span-7 lg:mt-0 lg:justify-center lg:rounded-none lg:px-14 lg:py-14 lg:shadow-none">
            <div
              aria-hidden="true"
              className="mx-auto mb-5 h-1.5 w-11 rounded-full bg-[#E2E8F5] lg:hidden"
            />

            {completed ? (
              <div className="my-auto flex flex-col items-center justify-center py-16 text-center animate-reveal">
                <div className="flex h-18 w-18 items-center justify-center rounded-3xl bg-[#EFF6FF] text-[#2563EB] shadow-[0_14px_30px_-14px_rgba(37,99,235,0.45)]">
                  <Check
                    className="h-8 w-8"
                    strokeWidth={2.6}
                    aria-hidden="true"
                  />
                </div>
                <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
                  출석체크가 완료되었습니다.
                </h1>
              </div>
            ) : !loading && !configured ? (
              <div className="my-auto py-12 text-center animate-reveal">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                  <SanctuaryMark className="h-6 w-6" />
                </div>
                <h1 className="mt-4 font-display text-xl font-bold text-[#0F172A]">
                  구글 시트 연결이 필요합니다
                </h1>
                <p className="mt-2 text-sm text-[#52607A]">
                  관리자 페이지에서 구글 시트를 연결해 주세요.
                </p>
              </div>
            ) : loading ? (
              <div className="my-auto flex flex-col items-center justify-center py-16 text-[#52607A]">
                <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
                <p className="mt-3 text-sm font-medium">불러오는 중입니다...</p>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between lg:flex-none animate-reveal"
              >
                <div>
                  <div className="pb-6">
                    <p className="font-display text-xs font-bold tracking-wider text-[#2563EB]">
                      SUNDAY CHECK-IN
                    </p>
                    <h1 className="mt-1.5 font-display text-[26px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                      청년부 출석체크
                    </h1>
                  </div>

                  {!canWrite && (
                    <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                      구글 시트 쓰기 권한이 연결되지 않았습니다. 관리자 페이지에서 Apps Script 웹 앱 URL을 설정해 주세요.
                    </div>
                  )}

                  <div className="space-y-5">
                    <div>
                      <label
                        htmlFor="cell-select"
                        className="block text-xs font-bold text-[#334155]"
                      >
                        소속 셀
                      </label>
                      <div className="relative mt-2">
                        <select
                          id="cell-select"
                          value={selectedCell}
                          onChange={(e) => {
                            setSelectedCell(e.target.value);
                            setSubmitError(null);
                          }}
                          disabled={cells.length === 0 || submitting}
                          className="block min-h-[54px] w-full appearance-none rounded-2xl border border-[#DCE4F2] bg-[#F8FAFF] pr-11 pl-4 text-base font-semibold text-[#0F172A] transition-all hover:border-[#BFD0EE] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#2563EB]/12 disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
                        >
                          {cells.length === 0 ? (
                            <option value="">등록된 셀이 없습니다</option>
                          ) : (
                            cells.map((cellName) => (
                              <option key={cellName} value={cellName}>
                                {cellName}
                              </option>
                            ))
                          )}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-[#2563EB]"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="member-name"
                        className="block text-xs font-bold text-[#334155]"
                      >
                        본인 이름
                      </label>
                      <input
                        id="member-name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="done"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          setSubmitError(null);
                        }}
                        disabled={submitting}
                        placeholder="이름을 입력하세요"
                        className="mt-2 block min-h-[54px] w-full rounded-2xl border border-[#DCE4F2] bg-[#F8FAFF] px-4 py-3 text-base font-semibold text-[#0F172A] placeholder:font-normal placeholder:text-[#94A3B8] transition-all hover:border-[#BFD0EE] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#2563EB]/12 disabled:bg-[#F1F5F9]"
                      />
                    </div>
                  </div>

                  {submitError && (
                    <p
                      className="mt-4 text-sm font-medium text-red-600"
                      role="alert"
                    >
                      {submitError}
                    </p>
                  )}
                </div>

                <div className="mt-8 pt-2">
                  <button
                    type="submit"
                    disabled={submitting || cells.length === 0 || !canWrite}
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3.5 text-[15px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(37,99,235,0.55)] transition-all duration-150 hover:bg-[#1D4ED8] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:shadow-none whitespace-nowrap cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        출석 기록 중...
                      </>
                    ) : (
                      <>
                        출석체크 하기
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
