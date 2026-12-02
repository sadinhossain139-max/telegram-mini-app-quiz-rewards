import { useCallback, useEffect, useRef, useState } from 'react';
import { claimAdReward, fetchSpinStatus, playSpinWheel } from '../lib/api';
import { ADSGRAM_REWARD_BLOCK_ID, useAdsgram } from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import type {
  AdStatusResponse,
  SpinSliceItem,
  ToastType,
  UserProfile,
} from '../types/user';

interface SpinTabProps {
  initData: string;
  onUserUpdate: (user: UserProfile) => void;
  onAdStatusUpdate: (status: AdStatusResponse) => void;
  onToast: (message: string, type: ToastType) => void;
}

const SLICE_COLORS = [
  '#0284c7', // 0: 10 pts (sky)
  '#4f46e5', // 1: 25 pts (indigo)
  '#7c3aed', // 2: 50 pts (violet)
  '#059669', // 3: +1 Energy (emerald)
  '#2563eb', // 4: 15 pts (blue)
  '#d97706', // 5: 100 pts (amber)
  '#db2777', // 6: 75 pts (pink)
  '#ea580c', // 7: 250 pts (orange jackpot)
];

const SPIN_DURATION_MS = 4200;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function SpinTab({
  initData,
  onUserUpdate,
  onAdStatusUpdate,
  onToast,
}: SpinTabProps) {
  const [slices, setSlices] = useState<SpinSliceItem[]>([]);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState(0);
  const [freeSpinsMax, setFreeSpinsMax] = useState(2);
  const [adSpinsLeft, setAdSpinsLeft] = useState(0);
  const [adSpinsMax, setAdSpinsMax] = useState(5);

  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [lastWin, setLastWin] = useState<SpinSliceItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSpinStatus(initData);
      setSlices(res.slices);
      setFreeSpinsLeft(res.freeSpinsLeft);
      setFreeSpinsMax(res.freeSpinsMax);
      setAdSpinsLeft(res.adSpinsLeft);
      setAdSpinsMax(res.adSpinsMax);
      onUserUpdate(res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load spin wheel'
      );
    } finally {
      setLoading(false);
    }
  }, [initData, onUserUpdate]);

  useEffect(() => {
    void loadStatus();
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [loadStatus]);

  const executeSpin = useCallback(
    async (useAdSpin: boolean) => {
      if (spinning) return;
      setError(null);
      setLastWin(null);
      setSpinning(true);
      impactOccurred('heavy');

      try {
        const res = await playSpinWheel(initData, useAdSpin);
        const sliceCount = Math.max(1, slices.length || 8);
        const sliceDeg = 360 / sliceCount;

        const targetMod =
          (360 - (res.sliceIndex * sliceDeg + sliceDeg / 2)) % 360;
        const currentMod = ((rotation % 360) + 360) % 360;
        const delta = (targetMod - currentMod + 360) % 360;
        const nextRotation = rotation + 5 * 360 + delta;

        setRotation(nextRotation);
        setFreeSpinsLeft(res.freeSpinsLeft);
        setAdSpinsLeft(res.adSpinsLeft);

        timerRef.current = window.setTimeout(() => {
          setSpinning(false);
          setLastWin(res.slice);
          onUserUpdate(res.user);
          notificationOccurred('success');
        }, SPIN_DURATION_MS);
      } catch (err) {
        setSpinning(false);
        const msg = err instanceof Error ? err.message : 'Spin failed';
        setError(msg);
        onToast(msg, 'error');
        notificationOccurred('error');
      }
    },
    [initData, onToast, onUserUpdate, rotation, slices.length, spinning]
  );

  const { showAd: showExtraSpinAd, isShowing: showingAd } = useAdsgram({
    blockId: ADSGRAM_REWARD_BLOCK_ID,
    onToast,
    onReward: async () => {
      try {
        const claimRes = await claimAdReward(initData, 'EXTRA_SPIN', 'REWARD');
        onUserUpdate(claimRes.user);
        onAdStatusUpdate(claimRes.adStatus);
        await executeSpin(true);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not unlock extra spin';
        setError(msg);
        onToast(msg, 'error');
        notificationOccurred('error');
      }
    },
  });

  const handleExtraSpinClick = async () => {
    if (spinning || showingAd) return;
    impactOccurred('medium');
    await showExtraSpinAd();
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-fuchsia-400 border-t-transparent" />
        <p className="mt-3 text-xs text-slate-400">Loading Lucky Spin...</p>
      </div>
    );
  }

  const sliceCount = Math.max(1, slices.length);
  const sliceDeg = 360 / sliceCount;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Lucky Spin Wheel</h2>
            <p className="text-xs text-slate-400">
              Spin daily for bonus points &amp; energy
            </p>
          </div>
          <span className="rounded-full bg-fuchsia-500/15 px-3 py-1 text-xs font-bold text-fuchsia-300 ring-1 ring-fuchsia-500/30">
            Free: {freeSpinsLeft}/{freeSpinsMax}
          </span>
        </div>

        {/* SVG Wheel */}
        <div className="relative mx-auto mt-6 flex w-72 max-w-full flex-col items-center">
          {/* Top Pointer */}
          <div
            aria-hidden="true"
            className="z-20 -mb-3 h-0 w-0 border-x-[12px] border-t-[20px] border-x-transparent border-t-amber-400 drop-shadow-[0_2px_6px_rgba(251,191,36,0.65)]"
          />

          <div className="relative h-68 w-68 rounded-full p-2 ring-4 ring-slate-800 shadow-[0_0_40px_rgba(56,189,248,0.18)]">
            <svg
              viewBox="0 0 300 300"
              className="h-full w-full"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.17, 0.67, 0.12, 0.99)`
                  : 'none',
              }}
            >
              {slices.map((slice, i) => {
                const startAngle = i * sliceDeg;
                const endAngle = (i + 1) * sliceDeg;
                const midAngle = startAngle + sliceDeg / 2;
                const labelPos = polarToCartesian(150, 150, 96, midAngle);

                return (
                  <g key={slice.index}>
                    <path
                      d={buildSlicePath(150, 150, 146, startAngle, endAngle)}
                      fill={SLICE_COLORS[i % SLICE_COLORS.length]}
                      stroke="#0f172a"
                      strokeWidth="2.5"
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill="#ffffff"
                      fontSize="12"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${midAngle}, ${labelPos.x}, ${labelPos.y})`}
                    >
                      {slice.label}
                    </text>
                  </g>
                );
              })}

              {/* Center Hub */}
              <circle
                cx="150"
                cy="150"
                r="26"
                fill="#0f172a"
                stroke="#38bdf8"
                strokeWidth="4"
              />
              <text
                x="150"
                y="151"
                fill="#f8fafc"
                fontSize="11"
                fontWeight="800"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                SPIN
              </text>
            </svg>
          </div>
        </div>

        {/* Prize Banner */}
        {lastWin && (
          <div className="mt-5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
              🎉 You Won!
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-white">
              {lastWin.rewardType === 'ENERGY'
                ? `⚡ +${lastWin.rewardValue} Energy`
                : `🪙 +${lastWin.rewardValue} Points`}
            </p>
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="mt-4 rounded-lg bg-rose-500/15 px-3 py-2 text-center text-xs text-rose-200 ring-1 ring-rose-500/30">
            {error}
          </p>
        )}

        {/* Controls */}
        <div className="mt-5 space-y-2.5">
          {freeSpinsLeft > 0 ? (
            <button
              type="button"
              disabled={spinning}
              onClick={() => void executeSpin(false)}
              className="w-full rounded-xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-indigo-500 px-4 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-fuchsia-500/25 transition active:scale-[0.98] disabled:opacity-55"
            >
              {spinning
                ? 'Spinning...'
                : `Spin Now (${freeSpinsLeft} free left)`}
            </button>
          ) : adSpinsLeft > 0 ? (
            <button
              type="button"
              disabled={spinning || showingAd}
              onClick={() => void handleExtraSpinClick()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 to-orange-500/20 px-4 py-3.5 text-sm font-bold text-amber-200 transition hover:from-amber-500/30 hover:to-orange-500/30 active:scale-[0.98] disabled:opacity-55"
            >
              <span>🎬</span>
              <span>
                {showingAd
                  ? 'Loading Rewarded Ad...'
                  : spinning
                    ? 'Spinning...'
                    : `Extra Spin (Watch Ad) · ${adSpinsLeft}/${adSpinsMax}`}
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-center text-xs text-slate-400">
              All free &amp; ad spins used for today (UTC). Come back tomorrow!
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
