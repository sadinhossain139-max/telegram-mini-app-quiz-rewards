import { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, Play, Sparkles } from 'lucide-react';
import { claimAdReward, fetchSpinStatus, playSpinWheel } from '../lib/api';
import { ADSGRAM_REWARD_BLOCK_ID, useAdsgram } from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import { Coin3D, EnergyBolt3D } from './GameIcons';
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

const SLICE_GRADIENTS: Array<{ id: string; start: string; end: string }> = [
  { id: 'sliceGrad0', start: '#38bdf8', end: '#0369a1' }, // Sky
  { id: 'sliceGrad1', start: '#818cf8', end: '#3730a3' }, // Indigo
  { id: 'sliceGrad2', start: '#c084fc', end: '#6b21a8' }, // Purple
  { id: 'sliceGrad3', start: '#34d399', end: '#047857' }, // Emerald
  { id: 'sliceGrad4', start: '#60a5fa', end: '#1d4ed8' }, // Royal Blue
  { id: 'sliceGrad5', start: '#fbbf24', end: '#b45309' }, // Gold
  { id: 'sliceGrad6', start: '#f472b6', end: '#be185d' }, // Pink
  { id: 'sliceGrad7', start: '#fb923c', end: '#c2410c' }, // Jackpot Orange
];

const RIM_LED_COUNT = 16;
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
      <div className="glass-card rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="skeleton-shimmer h-5 w-36 rounded-lg" />
            <div className="skeleton-shimmer h-3 w-48 rounded-lg" />
          </div>
          <div className="skeleton-shimmer h-7 w-20 rounded-full" />
        </div>
        <div className="skeleton-shimmer mx-auto mt-6 h-64 w-64 rounded-full" />
        <div className="skeleton-shimmer mt-6 h-12 w-full rounded-2xl" />
      </div>
    );
  }

  const sliceCount = Math.max(1, slices.length);
  const sliceDeg = 360 / sliceCount;

  return (
    <div className="space-y-4">
      <section className="glass-card rounded-3xl p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white">
              Lucky Spin Wheel
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Spin daily for bonus points &amp; energy
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 px-3 py-1 text-xs font-extrabold text-fuchsia-200">
            <Disc3 className="h-3.5 w-3.5" />
            <span>
              Free: {freeSpinsLeft}/{freeSpinsMax}
            </span>
          </span>
        </div>

        {/* 3D Metallic Golden Bezel Wheel */}
        <div className="relative mx-auto mt-5 flex w-72 max-w-full flex-col items-center">
          {/* Crisp Metallic 3D Top Pointer */}
          <svg
            viewBox="0 0 40 36"
            className="z-20 -mb-4 h-9 w-10"
            style={{ filter: 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.6))' }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="pointerGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="45%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>
            </defs>
            <path
              d="M20 34L4 7C2.8 4.8 4.4 2 7 2H33C35.6 2 37.2 4.8 36 7L20 34Z"
              fill="url(#pointerGold)"
              stroke="#FEF08A"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M20 30L9 7H20V30Z" fill="#FFFFFF" fillOpacity="0.28" />
            <circle cx="20" cy="9" r="3" fill="#FFFBEB" />
          </svg>

          {/* Outer Bezel + Rotating Inner Wheel */}
          <div
            className="relative flex h-72 w-72 items-center justify-center rounded-full"
            style={{
              boxShadow:
                '0 0 42px rgba(245, 158, 11, 0.22), 0 18px 36px rgba(0, 0, 0, 0.65)',
            }}
          >
            {/* Stationary Metallic Golden Outer Bezel + 16 Glowing LED Rim Dots */}
            <svg
              viewBox="0 0 320 320"
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="bezelOuterGold"
                  x1="20"
                  y1="20"
                  x2="300"
                  y2="300"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="30%" stopColor="#F59E0B" />
                  <stop offset="65%" stopColor="#B45309" />
                  <stop offset="100%" stopColor="#FDE047" />
                </linearGradient>
                <linearGradient
                  id="bezelInnerDark"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#090d1a" />
                </linearGradient>
              </defs>

              {/* Outer Metallic Ring */}
              <circle
                cx="160"
                cy="160"
                r="156"
                fill="none"
                stroke="url(#bezelOuterGold)"
                strokeWidth="8"
              />
              {/* Recessed LED Track */}
              <circle
                cx="160"
                cy="160"
                r="146"
                fill="none"
                stroke="url(#bezelInnerDark)"
                strokeWidth="12"
              />
              {/* Inner Gold Lip */}
              <circle
                cx="160"
                cy="160"
                r="140"
                fill="none"
                stroke="#FBBF24"
                strokeOpacity="0.65"
                strokeWidth="2"
              />

              {/* 16 Glowing LED Rim Dots */}
              {Array.from({ length: RIM_LED_COUNT }).map((_, idx) => {
                const angle = (idx * 360) / RIM_LED_COUNT;
                const pos = polarToCartesian(160, 160, 146, angle);
                const isBright = idx % 2 === 0;
                return (
                  <g key={idx}>
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isBright ? 4.8 : 4}
                      fill={isBright ? '#FEF08A' : '#38BDF8'}
                      fillOpacity={spinning ? 0.95 : 0.4}
                    />
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={2.6}
                      fill={isBright ? '#FFFBEB' : '#BAE6FD'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Rotating Glossy Wheel Slices */}
            <svg
              viewBox="0 0 300 300"
              className="h-[258px] w-[258px]"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.17, 0.67, 0.12, 0.99)`
                  : 'none',
              }}
            >
              <defs>
                {SLICE_GRADIENTS.map((g) => (
                  <linearGradient
                    key={g.id}
                    id={g.id}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={g.start} />
                    <stop offset="100%" stopColor={g.end} />
                  </linearGradient>
                ))}
                <radialGradient id="wheelSheen" cx="35%" cy="28%" r="65%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </radialGradient>
              </defs>

              {slices.map((slice, i) => {
                const startAngle = i * sliceDeg;
                const endAngle = (i + 1) * sliceDeg;
                const midAngle = startAngle + sliceDeg / 2;
                const labelPos = polarToCartesian(150, 150, 96, midAngle);
                const grad = SLICE_GRADIENTS[i % SLICE_GRADIENTS.length];

                return (
                  <g key={slice.index}>
                    <path
                      d={buildSlicePath(150, 150, 146, startAngle, endAngle)}
                      fill={`url(#${grad.id})`}
                      stroke="#090d1a"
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

              {/* Subtle Glossy Specular Sheen Overlay */}
              <circle cx="150" cy="150" r="145" fill="url(#wheelSheen)" />
            </svg>

            {/* 3D Metallic Center Hub Button */}
            <button
              type="button"
              disabled={spinning || (freeSpinsLeft <= 0 && adSpinsLeft <= 0)}
              onClick={() => {
                if (freeSpinsLeft > 0) {
                  void executeSpin(false);
                } else if (adSpinsLeft > 0) {
                  void handleExtraSpinClick();
                }
              }}
              className="absolute z-20 flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-200/80 text-xs font-extrabold tracking-wider text-amber-950 transition active:scale-95 disabled:cursor-default"
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, #FFFBEB 0%, #FDE047 38%, #F59E0B 78%, #B45309 100%)',
                boxShadow:
                  'inset 0 2px 3px rgba(255,255,255,0.7), 0 4px 14px rgba(0,0,0,0.55)',
              }}
              aria-label="Spin wheel"
            >
              SPIN
            </button>
          </div>
        </div>

        {/* Prize Banner */}
        {lastWin && (
          <div className="glass-card-emerald mt-5 rounded-2xl px-4 py-3.5 text-center">
            <p className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-4 w-4" />
              <span>You Won!</span>
            </p>
            <div className="mt-1 flex items-center justify-center gap-2">
              {lastWin.rewardType === 'ENERGY' ? (
                <EnergyBolt3D className="h-6 w-6" />
              ) : (
                <Coin3D className="h-6 w-6" />
              )}
              <p className="text-lg font-extrabold text-white">
                {lastWin.rewardType === 'ENERGY'
                  ? `+${lastWin.rewardValue} Energy`
                  : `+${lastWin.rewardValue} Points`}
              </p>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-center text-xs font-medium text-rose-200">
            {error}
          </p>
        )}

        {/* 3D Controls */}
        <div className="mt-5 space-y-2.5">
          {freeSpinsLeft > 0 ? (
            <button
              type="button"
              disabled={spinning}
              onClick={() => void executeSpin(false)}
              className="btn-3d-magenta flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
            >
              <Disc3 className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
              <span>
                {spinning
                  ? 'Spinning Wheel...'
                  : `Spin Now (${freeSpinsLeft} free left)`}
              </span>
            </button>
          ) : adSpinsLeft > 0 ? (
            <button
              type="button"
              disabled={spinning || showingAd}
              onClick={() => void handleExtraSpinClick()}
              className="btn-3d-gold flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {showingAd
                  ? 'Loading Rewarded Ad...'
                  : spinning
                    ? 'Spinning Wheel...'
                    : `Extra Spin (Watch Ad) · ${adSpinsLeft}/${adSpinsMax}`}
              </span>
            </button>
          ) : (
            <div className="glass-subcard rounded-2xl px-4 py-3.5 text-center text-xs font-medium text-slate-400">
              All free &amp; ad spins used for today (UTC). Come back tomorrow!
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
