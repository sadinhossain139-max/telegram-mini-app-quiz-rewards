import { useId } from 'react';

interface IconProps {
  className?: string;
}

/**
 * Glossy 3D Gold Coin SVG with metallic rim, embossed inner ring, and specular highlight.
 */
export function Coin3D({ className = 'h-6 w-6' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`coinRim-${uid}`}
          x1="6"
          y1="4"
          x2="42"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <radialGradient
          id={`coinFace-${uid}`}
          cx="35%"
          cy="28%"
          r="70%"
          fx="35%"
          fy="28%"
        >
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="28%" stopColor="#FDE047" />
          <stop offset="72%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
        <linearGradient
          id={`coinShine-${uid}`}
          x1="12"
          y1="8"
          x2="26"
          y2="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* 3D Depth Shadow Base */}
      <ellipse cx="24" cy="27" rx="20" ry="19" fill="#78350F" />
      {/* Outer Rim */}
      <circle cx="24" cy="23" r="20" fill={`url(#coinRim-${uid})`} />
      {/* Inner Face */}
      <circle
        cx="24"
        cy="23"
        r="16.2"
        fill={`url(#coinFace-${uid})`}
        stroke="#FEF08A"
        strokeOpacity="0.65"
        strokeWidth="1.2"
      />
      {/* Embossed Inner Ring */}
      <circle
        cx="24"
        cy="23"
        r="12.5"
        stroke="#B45309"
        strokeOpacity="0.45"
        strokeWidth="1.4"
      />
      {/* Center 4-Point Star Emblem */}
      <path
        d="M24 13.5L26.5 20.2L33 22.8L26.5 25.4L24 32L21.5 25.4L15 22.8L21.5 20.2L24 13.5Z"
        fill="#FFFBEB"
        stroke="#B45309"
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      {/* Specular Gloss Arc */}
      <path
        d="M11 16C13.5 10.8 18.8 8 24.5 8C27.5 8 30.2 8.9 32.4 10.4C26.5 9.8 17.5 12.2 11 16Z"
        fill={`url(#coinShine-${uid})`}
      />
    </svg>
  );
}

/**
 * Glossy 3D Glowing Cyan Energy Bolt SVG.
 */
export function EnergyBolt3D({ className = 'h-6 w-6' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`boltMain-${uid}`}
          x1="14"
          y1="4"
          x2="34"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="35%" stopColor="#38BDF8" />
          <stop offset="80%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
        <linearGradient
          id={`boltFacet-${uid}`}
          x1="20"
          y1="6"
          x2="28"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      {/* 3D Extruded Back */}
      <path
        d="M27.8 5.5L11.8 25.5H23.2L19.5 43.5L36.8 22.5H25.2L27.8 5.5Z"
        fill="#0C4A6E"
        transform="translate(1.5, 2)"
      />
      {/* Main Bolt */}
      <path
        d="M27.8 4.5L11.8 24.5H23.2L19.5 42.5L36.8 21.5H25.2L27.8 4.5Z"
        fill={`url(#boltMain-${uid})`}
        stroke="#BAE6FD"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Specular Facet */}
      <path
        d="M26.5 7.5L14.8 22.5H24.2L26.5 7.5Z"
        fill={`url(#boltFacet-${uid})`}
      />
    </svg>
  );
}

/**
 * Glossy 3D Golden Treasure Chest SVG for Day 7 Jackpot & milestones.
 */
export function TreasureChest3D({ className = 'h-10 w-10' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`chestGold-${uid}`}
          x1="8"
          y1="10"
          x2="48"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient
          id={`chestWood-${uid}`}
          x1="10"
          y1="14"
          x2="46"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#92400E" />
          <stop offset="55%" stopColor="#78350F" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
        <linearGradient
          id={`chestLid-${uid}`}
          x1="12"
          y1="10"
          x2="44"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      {/* Ambient Shadow */}
      <ellipse cx="28" cy="48" rx="20" ry="4" fill="#000000" fillOpacity="0.45" />
      {/* Chest Body */}
      <rect
        x="8"
        y="25"
        width="40"
        height="21"
        rx="4"
        fill={`url(#chestWood-${uid})`}
        stroke={`url(#chestGold-${uid})`}
        strokeWidth="2.5"
      />
      {/* Chest Lid */}
      <path
        d="M8 24C8 15.5 14 11 28 11C42 11 48 15.5 48 24V27H8V24Z"
        fill={`url(#chestLid-${uid})`}
        stroke={`url(#chestGold-${uid})`}
        strokeWidth="2.5"
      />
      {/* Gold Vertical Straps */}
      <rect x="15" y="12" width="4.5" height="33" fill={`url(#chestGold-${uid})`} />
      <rect x="36.5" y="12" width="4.5" height="33" fill={`url(#chestGold-${uid})`} />
      {/* Middle Seam Band */}
      <rect x="7" y="24" width="42" height="4" rx="1.5" fill={`url(#chestGold-${uid})`} />
      {/* Glowing Clasp */}
      <rect
        x="23.5"
        y="21.5"
        width="9"
        height="11"
        rx="2.5"
        fill="#FEF08A"
        stroke="#92400E"
        strokeWidth="1.5"
      />
      <circle cx="28" cy="26.5" r="2" fill="#78350F" />
      {/* Lid Specular Shine */}
      <path
        d="M14 16.5C18 14.2 24 13.5 34 14.2"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Glossy 3D Golden Trophy SVG for Quiz Complete & Leaderboard highlights.
 */
export function Trophy3D({ className = 'h-12 w-12' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`trophyGold-${uid}`}
          x1="12"
          y1="8"
          x2="44"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="35%" stopColor="#FACC15" />
          <stop offset="75%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient
          id={`trophyBase-${uid}`}
          x1="18"
          y1="40"
          x2="38"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      {/* Left & Right Handles */}
      <path
        d="M16 14H10.5C9.5 14 9 15 9 16.5C9 23.5 13 28 18.5 28.5"
        stroke={`url(#trophyGold-${uid})`}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M40 14H45.5C46.5 14 47 15 47 16.5C47 23.5 43 28 37.5 28.5"
        stroke={`url(#trophyGold-${uid})`}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {/* Cup Body */}
      <path
        d="M15 10H41V21C41 29 35.5 35 28 35C20.5 35 15 29 15 21V10Z"
        fill={`url(#trophyGold-${uid})`}
        stroke="#FEF08A"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />
      {/* Specular Reflection on Cup */}
      <path
        d="M19.5 13.5V21C19.5 25.5 21.5 28.8 24.5 30.8"
        stroke="#FFFFFF"
        strokeOpacity="0.6"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Stem */}
      <rect x="25" y="34.5" width="6" height="7" fill={`url(#trophyGold-${uid})`} />
      {/* Pedestal */}
      <rect
        x="17"
        y="41"
        width="22"
        height="8"
        rx="2.5"
        fill={`url(#trophyBase-${uid})`}
        stroke="#F59E0B"
        strokeOpacity="0.5"
        strokeWidth="1.2"
      />
      <rect x="22" y="44" width="12" height="2.2" rx="1" fill="#FACC15" />
    </svg>
  );
}

/**
 * Glossy 3D Streak Flame SVG.
 */
export function Flame3D({ className = 'h-4 w-4' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`flameOuter-${uid}`}
          x1="16"
          y1="3"
          x2="16"
          y2="29"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <path
        d="M16.8 3.2C17.4 8.2 13 10.6 12.2 14.2C10.5 12.8 10.2 10.5 10.6 8.8C7.2 11.4 5.5 15.2 5.5 19.2C5.5 24.9 10.2 29 16 29C21.8 29 26.5 24.9 26.5 19.2C26.5 13 22 7.5 16.8 3.2Z"
        fill={`url(#flameOuter-${uid})`}
      />
      <path
        d="M16 14.5C13.4 17.2 12 19.8 12 22.3C12 24.9 13.8 26.8 16 26.8C18.2 26.8 20 24.9 20 22.3C20 19.4 18.2 16.8 16 14.5Z"
        fill="#FEF08A"
      />
    </svg>
  );
}

/**
 * 3D Rank Medal SVG for Top 3 Leaderboard positions (gold / silver / bronze).
 */
export function RankMedal3D({
  rank,
  className = 'h-7 w-7',
}: IconProps & { rank: 1 | 2 | 3 }) {
  const uid = useId().replace(/:/g, '');
  const palette =
    rank === 1
      ? {
          top: '#FEF08A',
          mid: '#F59E0B',
          bot: '#92400E',
          ribbon: '#2563EB',
          text: '#451A03',
        }
      : rank === 2
        ? {
            top: '#F8FAFC',
            mid: '#94A3B8',
            bot: '#475569',
            ribbon: '#4F46E5',
            text: '#0F172A',
          }
        : {
            top: '#FED7AA',
            mid: '#EA580C',
            bot: '#7C2D12',
            ribbon: '#059669',
            text: '#431407',
          };

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`medal-${rank}-${uid}`}
          x1="8"
          y1="10"
          x2="28"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={palette.top} />
          <stop offset="50%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.bot} />
        </linearGradient>
      </defs>
      {/* Ribbons */}
      <path d="M12 4H17L19 14H14L12 4Z" fill={palette.ribbon} />
      <path d="M24 4H19L17 14H22L24 4Z" fill={palette.ribbon} fillOpacity="0.8" />
      {/* Medal Coin */}
      <circle cx="18" cy="22" r="11" fill={palette.bot} transform="translate(0, 1.5)" />
      <circle
        cx="18"
        cy="21.5"
        r="11"
        fill={`url(#medal-${rank}-${uid})`}
        stroke={palette.top}
        strokeWidth="1.2"
      />
      <text
        x="18"
        y="22.5"
        fill={palette.text}
        fontSize="11"
        fontWeight="900"
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {rank}
      </text>
    </svg>
  );
}
