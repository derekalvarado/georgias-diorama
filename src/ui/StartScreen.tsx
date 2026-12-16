import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Snowflake,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import { getBiome, listBiomes } from '../biomes/biomeRegistry';
import type { BiomeDefinition } from '../biomes/types';
import { listPresetsForBiome, type PresetDef } from '../store/presets';
import { useDioramaStore } from '../store/useDioramaStore';
import type { SavedDioramaSummary, WorldTileSize } from '../store/types';

const POLAROID_TILTS = ['-1.3deg', '1.1deg', '-0.8deg', '1.4deg', '-1.0deg', '0.9deg'];

type TapeVariant = 'mint' | 'butter' | 'sky' | 'coral';

const TAPE_PATTERNS: Array<{
  variant: TapeVariant;
  position: 'top-left' | 'top-right' | 'both';
}> = [
  { variant: 'mint', position: 'top-left' },
  { variant: 'butter', position: 'both' },
  { variant: 'sky', position: 'top-left' },
  { variant: 'coral', position: 'top-right' },
];

/** Illustrated parchment ribbon header with tiny wildflowers and a fluttering butterfly */
function StorybookRibbonTitle() {
  return (
    <div className="relative mx-auto flex w-full max-w-[390px] flex-col items-center select-none">
      {/* Delicate botanical & butterfly flourishes above the ribbon */}
      <svg
        viewBox="0 0 380 112"
        className="w-full overflow-visible drop-shadow-[0_2px_4px_rgba(61,49,30,0.12)]"
        aria-hidden="true"
      >
        {/* Left flower & leaf cluster */}
        <g transform="translate(22, 16)">
          <path
            d="M28 34 C16 28, 10 18, 12 10"
            fill="none"
            stroke="#5D8F63"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <ellipse cx="14" cy="24" rx="7" ry="3.5" transform="rotate(-35 14 24)" fill="#7AB372" />
          <ellipse cx="26" cy="22" rx="6" ry="3.2" transform="rotate(20 26 22)" fill="#65A168" />
          {/* Little sky flower */}
          <g transform="translate(10, 14)">
            <circle cx="0" cy="-4.5" r="3.4" fill="#82C6E2" />
            <circle cx="4.3" cy="-1.2" r="3.4" fill="#82C6E2" />
            <circle cx="2.6" cy="3.8" r="3.4" fill="#82C6E2" />
            <circle cx="-2.6" cy="3.8" r="3.4" fill="#82C6E2" />
            <circle cx="-4.3" cy="-1.2" r="3.4" fill="#82C6E2" />
            <circle cx="0" cy="0" r="2.6" fill="#F9CA52" />
          </g>
          {/* Little yellow daisy */}
          <g transform="translate(34, 8)">
            <circle cx="0" cy="-4.8" r="3.2" fill="#F9CA52" />
            <circle cx="4.5" cy="-1.4" r="3.2" fill="#F9CA52" />
            <circle cx="2.8" cy="3.9" r="3.2" fill="#F9CA52" />
            <circle cx="-2.8" cy="3.9" r="3.2" fill="#F9CA52" />
            <circle cx="-4.5" cy="-1.4" r="3.2" fill="#F9CA52" />
            <circle cx="0" cy="0" r="2.5" fill="#E86A58" />
          </g>
          {/* Tiny coral bud */}
          <circle cx="52" cy="12" r="3.3" fill="#E86A58" />
          <circle cx="62" cy="15" r="2.4" fill="#F29B8B" />
        </g>

        {/* Right butterfly & berry sprig */}
        <g transform="translate(292, 10)">
          <path
            d="M8 22 C18 14, 28 16, 36 26"
            fill="none"
            stroke="#5D8F63"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse cx="14" cy="14" rx="6" ry="3" transform="rotate(-25 14 14)" fill="#7AB372" />
          <ellipse cx="28" cy="19" rx="6" ry="3" transform="rotate(28 28 19)" fill="#65A168" />
          {/* Butterfly */}
          <g transform="translate(42, 14) rotate(12)">
            <ellipse cx="-6" cy="-4" rx="6.5" ry="4.5" transform="rotate(-25 -6 -4)" fill="#F9C75E" stroke="#C98A28" strokeWidth="1" />
            <ellipse cx="6" cy="-4" rx="6.5" ry="4.5" transform="rotate(25 6 -4)" fill="#F9C75E" stroke="#C98A28" strokeWidth="1" />
            <ellipse cx="-4.5" cy="3.5" rx="4.5" ry="3.2" transform="rotate(20 -4.5 3.5)" fill="#F28C7D" stroke="#C45C4E" strokeWidth="1" />
            <ellipse cx="4.5" cy="3.5" rx="4.5" ry="3.2" transform="rotate(-20 4.5 3.5)" fill="#F28C7D" stroke="#C45C4E" strokeWidth="1" />
            <ellipse cx="0" cy="0" rx="1.6" ry="5.5" fill="#463829" />
          </g>
        </g>

        {/* Left & Right folded ribbon tails */}
        <path
          d="M14 54 L58 46 L52 84 L12 88 L26 71 Z"
          fill="#ECDCB9"
          stroke="#B59B72"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M366 54 L322 46 L328 84 L368 88 L354 71 Z"
          fill="#ECDCB9"
          stroke="#B59B72"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Ribbon underside fold triangles */}
        <path d="M44 76 L58 84 L58 68 Z" fill="#C9B086" />
        <path d="M336 76 L322 84 L322 68 Z" fill="#C9B086" />

        {/* Main arched parchment banner */}
        <path
          d="M40 36 Q190 22 340 36 L336 82 Q190 68 44 82 Z"
          fill="#F9EDD2"
          stroke="#B59B72"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Subtle stitched inner accent */}
        <path
          d="M50 42 Q190 29 330 42"
          fill="none"
          stroke="#D7C098"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <path
          d="M52 75 Q190 62 328 75"
          fill="none"
          stroke="#D7C098"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />

        {/* Tiny bottom berry & leaf accent */}
        <g transform="translate(80, 82)">
          <ellipse cx="0" cy="4" rx="6" ry="2.8" transform="rotate(-18 0 4)" fill="#7AB372" />
          <ellipse cx="11" cy="7" rx="5.5" ry="2.6" transform="rotate(22 11 7)" fill="#639D65" />
          <circle cx="19" cy="4" r="3" fill="#E86A58" />
        </g>
        <g transform="translate(282, 82)">
          <ellipse cx="10" cy="5" rx="6" ry="2.8" transform="rotate(15 10 5)" fill="#7AB372" />
          <circle cx="0" cy="4" r="3.1" fill="#E86A58" />
          <circle cx="-8" cy="8" r="2.4" fill="#F29B8B" />
        </g>
      </svg>

      {/* Crisp accessible H1 centered inside the arched ribbon */}
      <h1 className="font-display pointer-events-none absolute inset-x-0 top-[35%] text-center text-[23px] font-bold tracking-tight text-[#233832] sm:text-[28px] md:text-[26px] lg:text-[30px]">
        Georgia&apos;s Diorama
      </h1>
    </div>
  );
}

/** Tiny hand-drawn green leaf flourish next to "My Worlds" */
function LeafFlourish() {
  return (
    <svg viewBox="0 0 36 28" className="h-6 w-7 shrink-0" aria-hidden="true">
      <path
        d="M5 23 C12 17, 19 10, 29 5"
        fill="none"
        stroke="#4D8F5B"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse cx="15" cy="11" rx="7.5" ry="4" transform="rotate(-38 15 11)" fill="#79B472" />
      <ellipse cx="23" cy="17" rx="6.5" ry="3.5" transform="rotate(24 23 17)" fill="#589B62" />
    </svg>
  );
}

/** Hand-drawn craft scissors + sparkles icon for the "+ Make New" scrapbook card */
function CraftScissorsIcon() {
  return (
    <svg viewBox="0 0 88 68" className="h-14 w-20 text-[#96734A]" aria-hidden="true">
      {/* Sparkles */}
      <path
        d="M66 14 L68.2 20 L74 22 L68.2 24 L66 30 L63.8 24 L58 22 L63.8 20 Z"
        fill="#E9B243"
      />
      <path
        d="M17 10 L18.5 14 L22.5 15.5 L18.5 17 L17 21 L15.5 17 L11.5 15.5 L15.5 14 Z"
        fill="#E9B243"
      />
      <circle cx="72" cy="40" r="2.2" fill="#E86A58" opacity="0.8" />
      {/* Scissors */}
      <g
        transform="translate(18, 12) rotate(-14 26 24)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="36" r="7.5" fill="#FFF8E7" />
        <circle cx="28" cy="42" r="7.5" fill="#FFF8E7" />
        <path d="M18 31 L46 8" />
        <path d="M26 35 L48 22" />
        <circle cx="29" cy="25" r="1.8" fill="currentColor" />
      </g>
    </svg>
  );
}

/** Illustrated mini blank mossy meadow square for the "Fresh Meadow" starter option */
function BlankMeadowIllustration() {
  return (
    <svg viewBox="0 0 180 135" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="meadowSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#BFE5F5" />
          <stop offset="100%" stopColor="#EFF8EE" />
        </linearGradient>
      </defs>
      <rect width="180" height="135" fill="url(#meadowSky)" />
      {/* Soft clouds */}
      <g fill="#FFFFFF" opacity="0.88">
        <ellipse cx="42" cy="28" rx="18" ry="8" />
        <ellipse cx="52" cy="24" rx="12" ry="7" />
        <ellipse cx="136" cy="24" rx="16" ry="7" />
      </g>
      {/* Isometric diorama cutaway block */}
      <g transform="translate(90, 74)">
        {/* Left earth cutaway */}
        <polygon points="-54,0 0,26 0,48 -54,22" fill="#A67E56" stroke="#7A5A3A" strokeWidth="2" strokeLinejoin="round" />
        {/* Right earth cutaway */}
        <polygon points="54,0 0,26 0,48 54,22" fill="#8C6744" stroke="#7A5A3A" strokeWidth="2" strokeLinejoin="round" />
        {/* Pebbles in cutaway */}
        <ellipse cx="-26" cy="22" rx="6" ry="3.5" fill="#C4AE94" opacity="0.8" />
        <ellipse cx="22" cy="26" rx="5" ry="3" fill="#B59F85" opacity="0.75" />
        {/* Mossy green top */}
        <polygon points="0,-26 54,0 0,26 -54,0" fill="#77B959" stroke="#4D8F5B" strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="-14" cy="-2" rx="18" ry="8" fill="#8ECA69" opacity="0.65" />
        <ellipse cx="18" cy="4" rx="14" ry="6" fill="#5FA354" opacity="0.45" />
        {/* Cute tiny flowers & tufts */}
        <circle cx="-18" cy="-4" r="3" fill="#FFFDF7" />
        <circle cx="-18" cy="-4" r="1.3" fill="#F7C94C" />
        <circle cx="14" cy="-8" r="3" fill="#F9CA52" />
        <circle cx="4" cy="9" r="2.8" fill="#F28C7D" />
        <path d="M-4,-12 L-2,-17 M-2,-12 L2,-16" stroke="#467E46" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M24,2 L26,-3 M26,2 L29,-2" stroke="#467E46" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Isometric snowy diorama block; with a frozen pond, cabin and bare tree for the showcase */
function SnowfieldIllustration({ showcase = false }: { showcase?: boolean }) {
  return (
    <svg viewBox="0 0 180 135" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={showcase ? 'snowSkyA' : 'snowSkyB'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B9D3EE" />
          <stop offset="100%" stopColor="#F3E6EA" />
        </linearGradient>
      </defs>
      <rect width="180" height="135" fill={`url(#${showcase ? 'snowSkyA' : 'snowSkyB'})`} />
      {/* Falling snow */}
      <g fill="#FFFFFF" opacity="0.9">
        <circle cx="24" cy="22" r="1.8" />
        <circle cx="58" cy="14" r="1.4" />
        <circle cx="96" cy="26" r="1.6" />
        <circle cx="140" cy="16" r="1.8" />
        <circle cx="160" cy="40" r="1.3" />
        <circle cx="16" cy="52" r="1.4" />
        <circle cx="124" cy="44" r="1.2" />
      </g>
      <g transform="translate(90, 78)">
        {/* Frozen earth cutaway */}
        <polygon points="-54,0 0,26 0,48 -54,22" fill="#94817A" stroke="#6E5E5A" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="54,0 0,26 0,48 54,22" fill="#7D6B66" stroke="#6E5E5A" strokeWidth="2" strokeLinejoin="round" />
        {/* Snow blanket band on the cutaway with icicles */}
        <polygon points="-54,0 0,26 0,33 -54,7" fill="#E4ECF7" />
        <polygon points="54,0 0,26 0,33 54,7" fill="#D3DEEE" />
        <path d="M-40,12 l2,6 l2,-6 M-20,22 l2,7 l2,-7 M20,22 l2,6 l2,-6 M38,13 l2,7 l2,-7" fill="#CFE6F5" stroke="#CFE6F5" strokeWidth="1.2" />
        {/* Snowy top */}
        <polygon points="0,-26 54,0 0,26 -54,0" fill="#F7FAFE" stroke="#BFCDE2" strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="16" cy="6" rx="18" ry="7" fill="#DCE5F3" opacity="0.7" />
        {showcase ? (
          <g>
            {/* Frozen pond */}
            <ellipse cx="-12" cy="4" rx="22" ry="9" fill="#BFE3F2" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M-24,3 q8,-4 16,0 M-8,7 q6,-3 12,0" stroke="#FFFFFF" strokeWidth="1.4" fill="none" opacity="0.8" />
            {/* Cabin */}
            <g transform="translate(24,-14)">
              <rect x="-9" y="-4" width="18" height="11" fill="#B88A63" stroke="#6E4A38" strokeWidth="1.2" />
              <polygon points="-12,-4 0,-14 12,-4" fill="#FFFFFF" stroke="#BFCDE2" strokeWidth="1.2" />
              <rect x="2" y="-1" width="5" height="4" fill="#FFD27A" />
            </g>
            {/* Bare tree */}
            <g stroke="#7A6050" strokeWidth="1.6" strokeLinecap="round" fill="none">
              <path d="M-34,-6 L-34,-30 M-34,-18 L-42,-28 M-34,-22 L-27,-32 M-42,-28 L-45,-33 M-27,-32 L-24,-36" />
            </g>
            {/* Snowman */}
            <circle cx="8" cy="12" r="4.5" fill="#FFFFFF" stroke="#BFCDE2" strokeWidth="1" />
            <circle cx="8" cy="5.5" r="3.2" fill="#FFFFFF" stroke="#BFCDE2" strokeWidth="1" />
            <path d="M8,5.5 l3.5,0.6" stroke="#F08A2C" strokeWidth="1.3" />
          </g>
        ) : (
          <g>
            <circle cx="-16" cy="-4" r="2" fill="#FFFFFF" />
            <path d="M-4,-12 L-2,-17 M-2,-12 L2,-16" stroke="#8C7262" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M24,2 L26,-3 M26,2 L29,-2" stroke="#8C7262" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="12" cy="-8" r="2.4" fill="#D8342E" />
          </g>
        )}
      </g>
    </svg>
  );
}

/** Illustrated isometric 1x1, 2x2, or 3x3 diorama block for the world size picker */
function WorldSizeIllustration({
  tileSize,
  isWinter,
}: {
  tileSize: WorldTileSize;
  isWinter: boolean;
}) {
  // Isometric projection scaled so 1x1 looks cozy, 2x2 looks spacious, 3x3 looks grand
  const halfSpan = tileSize === 1 ? 30 : tileSize === 2 ? 44 : 56;
  const rx = halfSpan;
  const ry = halfSpan * 0.48;
  const depth = tileSize === 1 ? 19 : tileSize === 2 ? 16 : 14;
  const cx = 90;
  const cy = tileSize === 1 ? 68 : tileSize === 2 ? 66 : 64;

  const iso = (u: number, v: number): [number, number] => {
    // u, v in [0..1] along the two isometric axes
    const du = u - 0.5;
    const dv = v - 0.5;
    return [cx + (du - dv) * rx, cy + (du + dv) * ry];
  };

  const topPt = iso(0, 0);
  const rightPt = iso(1, 0);
  const botPt = iso(1, 1);
  const leftPt = iso(0, 1);

  const skyTop = isWinter ? '#B9D3EE' : '#BFE5F5';
  const skyBot = isWinter ? '#F3E6EA' : '#EFF8EE';
  const topFill = isWinter ? '#F5F9FE' : '#79BA5B';
  const topStroke = isWinter ? '#B4C5DF' : '#4D8F5B';
  const seamStroke = isWinter ? '#C5D4E8' : '#589D53';
  const leftWall = isWinter ? '#94817A' : '#A67E56';
  const rightWall = isWinter ? '#7D6B66' : '#8C6744';
  const wallStroke = isWinter ? '#6E5E5A' : '#7A5A3A';
  const gradId = `sizeSky_${tileSize}_${isWinter ? 'w' : 'f'}`;

  const gridLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 1; i < tileSize; i++) {
    const f = i / tileSize;
    const [ax, ay] = iso(f, 0);
    const [bx, by] = iso(f, 1);
    gridLines.push({ x1: ax, y1: ay, x2: bx, y2: by });
    const [cx1, cy1] = iso(0, f);
    const [dx1, dy1] = iso(1, f);
    gridLines.push({ x1: cx1, y1: cy1, x2: dx1, y2: dy1 });
  }

  return (
    <svg viewBox="0 0 180 124" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
      </defs>
      <rect width="180" height="124" fill={`url(#${gradId})`} />

      {/* Subtle storybook clouds / snow flurries */}
      {isWinter ? (
        <g fill="#FFFFFF" opacity="0.9">
          <circle cx="28" cy="20" r="1.8" />
          <circle cx="62" cy="14" r="1.4" />
          <circle cx="138" cy="18" r="1.8" />
          <circle cx="154" cy="34" r="1.4" />
        </g>
      ) : (
        <g fill="#FFFFFF" opacity="0.86">
          <ellipse cx="38" cy="24" rx="15" ry="6.5" />
          <ellipse cx="47" cy="20" rx="10" ry="5.5" />
          <ellipse cx="144" cy="22" rx="14" ry="6" />
        </g>
      )}

      {/* Soft floating drop shadow under the diorama island */}
      <ellipse
        cx={cx}
        cy={botPt[1] + depth + 6}
        rx={rx * 0.78}
        ry={ry * 0.42}
        fill="#233832"
        opacity="0.11"
      />

      {/* Left cutaway wall */}
      <polygon
        points={`${leftPt[0]},${leftPt[1]} ${botPt[0]},${botPt[1]} ${botPt[0]},${botPt[1] + depth} ${leftPt[0]},${leftPt[1] + depth}`}
        fill={leftWall}
        stroke={wallStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Right cutaway wall */}
      <polygon
        points={`${rightPt[0]},${rightPt[1]} ${botPt[0]},${botPt[1]} ${botPt[0]},${botPt[1] + depth} ${rightPt[0]},${rightPt[1] + depth}`}
        fill={rightWall}
        stroke={wallStroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Snow lip on winter cutaway */}
      {isWinter && (
        <>
          <polygon
            points={`${leftPt[0]},${leftPt[1]} ${botPt[0]},${botPt[1]} ${botPt[0]},${botPt[1] + 5} ${leftPt[0]},${leftPt[1] + 5}`}
            fill="#E4ECF7"
          />
          <polygon
            points={`${rightPt[0]},${rightPt[1]} ${botPt[0]},${botPt[1]} ${botPt[0]},${botPt[1] + 5} ${rightPt[0]},${rightPt[1] + 5}`}
            fill="#D3DEEE"
          />
        </>
      )}

      {/* Top square surface */}
      <polygon
        points={`${topPt[0]},${topPt[1]} ${rightPt[0]},${rightPt[1]} ${botPt[0]},${botPt[1]} ${leftPt[0]},${leftPt[1]}`}
        fill={topFill}
        stroke={topStroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Tile subdivision lines showing 2x2 or 3x3 squares */}
      {gridLines.map((l, idx) => (
        <line
          key={idx}
          x1={l.x1}
          y1={l.y1}
          x2={l.x2}
          y2={l.y2}
          stroke={seamStroke}
          strokeWidth="1.5"
          strokeDasharray="3.5 2.5"
          opacity="0.9"
        />
      ))}

      {/* Cute little center tree / sparkle landmark so the scale reads immediately */}
      <g transform={`translate(${cx}, ${cy - 1})`}>
        {isWinter ? (
          <>
            <polygon points="0,-13 6,-2 -6,-2" fill="#3B6D57" stroke="#284B3C" strokeWidth="1" />
            <polygon points="0,-13 4,-6 -4,-6" fill="#FFFFFF" />
            <rect x="-1.3" y="-2" width="2.6" height="3.5" fill="#74513B" />
          </>
        ) : (
          <>
            <rect x="-1.4" y="-3" width="2.8" height="4.5" fill="#7D5236" />
            <circle cx="0" cy="-7" r="5.5" fill="#4C904B" stroke="#366B36" strokeWidth="1" />
            <circle cx="-1.5" cy="-8.5" r="2.2" fill="#77BE63" opacity="0.7" />
          </>
        )}
      </g>
    </svg>
  );
}

const WORLD_SIZE_OPTIONS: Array<{
  tileSize: WorldTileSize;
  title: string;
  badge: string;
  subtitle: string;
}> = [
  {
    tileSize: 1,
    title: 'Single Square',
    badge: '1×1',
    subtitle: 'Cozy classic diorama',
  },
  {
    tileSize: 2,
    title: '2×2 Squares',
    badge: '2×2',
    subtitle: '4× space to build',
  },
  {
    tileSize: 3,
    title: '3×3 Squares',
    badge: '3×3',
    subtitle: '9× giant world',
  },
];

/** Picture for a starter preset card */
function PresetPicture({ preset, baseUrl }: { preset: PresetDef; baseUrl: string }) {
  const biome = getBiome(preset.biomeId);
  if (biome.group === 'winter') return <SnowfieldIllustration showcase={preset.kind === 'showcase'} />;
  if (preset.kind === 'blank') return <BlankMeadowIllustration />;
  return (
    <img
      src={`${baseUrl}icons/icon-512.png`}
      alt={preset.name}
      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
    />
  );
}

function BiomeIcon({ biome, className }: { biome: BiomeDefinition; className: string }) {
  return biome.group === 'winter' ? <Snowflake className={className} /> : <Trees className={className} />;
}

export function StartScreen() {
  const savedWorlds = useDioramaStore((s) => s.savedWorlds);
  const worldsLoaded = useDioramaStore((s) => s.worldsLoaded);
  const startNewWorld = useDioramaStore((s) => s.startNewWorld);
  const openSavedWorld = useDioramaStore((s) => s.openSavedWorld);
  const renameWorldInGallery = useDioramaStore((s) => s.renameWorldInGallery);
  const duplicateWorldInGallery = useDioramaStore((s) => s.duplicateWorldInGallery);
  const deleteWorldInGallery = useDioramaStore((s) => s.deleteWorldInGallery);

  const biomes = listBiomes();
  const [selectedBiomeId, setSelectedBiomeId] = useState(biomes[0]?.id ?? 'woodland');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [pendingPreset, setPendingPreset] = useState<PresetDef | null>(null);
  const [openedSizeFromNewModal, setOpenedSizeFromNewModal] = useState(false);
  const [menuWorldId, setMenuWorldId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const baseUrl = import.meta.env.BASE_URL;
  const latestWorld: SavedDioramaSummary | undefined = savedWorlds[0];
  const activeBiome = getBiome(selectedBiomeId);
  const biomePresets = listPresetsForBiome(selectedBiomeId);
  const showcasePreset = biomePresets.find((p) => p.kind === 'showcase') ?? biomePresets[0];

  // Close open popovers/modals on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingPreset) {
          setPendingPreset(null);
        } else {
          setIsNewModalOpen(false);
        }
        setMenuWorldId(null);
        setEditingId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPreset]);

  const handlePlayHero = () => {
    if (latestWorld) {
      void openSavedWorld(latestWorld.id);
    } else {
      startNewWorld(showcasePreset.id, selectedBiomeId);
    }
  };

  const beginRename = (world: SavedDioramaSummary) => {
    setMenuWorldId(null);
    setConfirmDeleteId(null);
    setEditingId(world.id);
    setEditingName(world.name);
  };

  const commitRename = async () => {
    if (!editingId) return;
    await renameWorldInGallery(editingId, editingName);
    setEditingId(null);
  };

  const handleChoosePreset = (preset: PresetDef, fromNewModal: boolean) => {
    setIsNewModalOpen(false);
    setOpenedSizeFromNewModal(fromNewModal);
    setPendingPreset(preset);
  };

  const handleConfirmWorldSize = (tileSize: WorldTileSize) => {
    if (!pendingPreset) return;
    const presetId = pendingPreset.id;
    const biomeId = pendingPreset.biomeId;
    setPendingPreset(null);
    setIsNewModalOpen(false);
    startNewWorld(presetId, biomeId, tileSize);
  };

  const handleBackToPresetPicker = () => {
    setPendingPreset(null);
    setIsNewModalOpen(true);
  };

  return (
    <div
      className="bookcloth-surface relative flex h-full w-full items-center justify-center overflow-hidden safe-top safe-bottom safe-x"
      onClick={() => {
        if (menuWorldId) {
          setMenuWorldId(null);
          setConfirmDeleteId(null);
        }
      }}
    >
      {/* Subtle stitched hardcover border accent around the cloth cover */}
      <div
        className="pointer-events-none absolute inset-2.5 rounded-[28px] border-2 border-dashed border-[#6AA894]/35 sm:inset-3.5"
        aria-hidden="true"
      />

      {/* Open Picture-Book Shell */}
      <div className="relative flex h-full max-h-[790px] w-full max-w-[1160px] items-stretch py-2 pr-10 sm:py-3 sm:pr-12 md:py-4 md:pr-14">
        {/* Stacked paper pages peeking out of the left/right edges */}
        <div
          className="pointer-events-none absolute inset-y-3 left-1.5 right-8 rounded-[24px] border border-[#D4C3A3] bg-[#EFE3C8] shadow-[0_18px_42px_rgba(17,41,34,0.45)] sm:inset-y-4 sm:right-10 md:inset-y-5 md:right-12"
          aria-hidden="true"
        />

        {/* Right-Edge Protruding Fabric Biome Bookmark Tabs */}
        <div
          className="absolute right-0 top-[14%] z-20 flex flex-col gap-2.5"
          role="tablist"
          aria-label="Diorama worlds"
        >
          {biomes.map((b) => {
            const active = b.id === selectedBiomeId;
            return (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedBiomeId(b.id)}
                title={b.name}
                className={`bookmark-ribbon flex min-h-[58px] flex-col items-center justify-center gap-0.5 pl-2.5 pr-5 text-[11px] font-extrabold text-[#FFFDF8] shadow-md transition ${
                  active
                    ? 'w-[80px] sm:w-[88px] translate-x-0'
                    : 'w-[70px] sm:w-[76px] opacity-85 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: b.accentColor || '#4D8F5B',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 10px rgba(24,52,44,0.32)',
                }}
              >
                <BiomeIcon biome={b} className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap leading-tight">{b.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Main Open Cotton-Paper Spread */}
        <div className="storybook-page relative z-10 grid h-full w-full grid-cols-1 overflow-y-auto rounded-[22px] border-2 border-[#D7C4A1] shadow-[0_12px_30px_rgba(20,46,38,0.34)] md:grid-cols-2 md:overflow-hidden">
          {/* Center Sewn Book Spine (landscape two-page spread) */}
          <div
            className="pointer-events-none absolute inset-y-4 left-1/2 z-20 hidden -translate-x-1/2 border-l-2 border-dashed border-[#D3BE97]/75 md:block"
            aria-hidden="true"
          />

          {/* ==================== LEFT PAGE: HERO & PLAY ==================== */}
          <section className="book-gutter-left relative flex flex-col items-center justify-center gap-6 px-5 py-5 sm:px-7 sm:py-6 md:px-8 md:py-7">
            {/* Illustrated Ribbon Banner Title */}
            <StorybookRibbonTitle />

            {/* Scalloped Storybook Hero Diorama Window */}
            <div className="flex w-full flex-col items-center justify-center">
              <button
                type="button"
                onClick={handlePlayHero}
                aria-label={latestWorld ? `Open ${latestWorld.name}` : `Start ${showcasePreset.name}`}
                className="group relative w-full max-w-[430px] rounded-[34px] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#4D8F5B]/45"
              >
                {/* Decorative outer double-rimmed storybook cartouche */}
                <div className="rounded-[34px] border-2 border-[#D4BC92] bg-[#FFFDF8] p-2.5 shadow-[0_12px_26px_rgba(74,56,30,0.15)] transition duration-200 group-hover:scale-[1.012] group-active:scale-[0.99]">
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[24px] border-2 border-[#E7D8B8] bg-[#DCEBE2]">
                    {latestWorld?.thumbnailDataUrl || activeBiome.group !== 'winter' ? (
                      <img
                        src={latestWorld?.thumbnailDataUrl || `${baseUrl}icons/icon-512.png`}
                        alt={latestWorld ? latestWorld.name : `${showcasePreset.name} preview`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <SnowfieldIllustration showcase />
                    )}
                    {/* Soft warm vignette inside storybook window */}
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[22px] shadow-[inset_0_0_24px_rgba(35,56,50,0.16)]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Little paper caption ribbon tucked neatly onto the bottom edge */}
                <span className="font-hand absolute -bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#D4BC92] bg-[#FFFBF1] px-4 py-0.5 text-[18px] leading-snug text-[#233832] shadow-sm">
                  {latestWorld ? latestWorld.name : showcasePreset.name}
                </span>
              </button>
            </div>

            {/* Chunky Tactile Action Buttons */}
            <div className="mt-2 flex w-full max-w-[430px] items-center gap-3.5">
              <button
                type="button"
                onClick={handlePlayHero}
                className="storybook-btn storybook-btn-coral font-display flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full px-5 text-xl font-semibold tracking-wide"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => setIsNewModalOpen(true)}
                className="storybook-btn storybook-btn-butter font-display flex min-h-[56px] flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-lg font-semibold"
              >
                <Plus className="h-5 w-5 stroke-[2.8]" />
                <span>New World</span>
              </button>
            </div>
          </section>

          {/* ==================== RIGHT PAGE: MY WORLDS SCRAPBOOK ==================== */}
          <section className="book-gutter-right relative flex flex-col border-t-2 border-dashed border-[#DECBA8] px-5 py-5 sm:px-7 sm:py-6 md:h-full md:min-h-0 md:border-t-0 md:px-8 md:py-7">
            {/* Scrapbook Heading */}
            <div className="mb-4 flex items-center justify-center gap-2">
              <h2 className="font-display text-2xl font-bold text-[#233832] sm:text-[28px]">
                My Worlds
              </h2>
              <LeafFlourish />
            </div>

            {/* Scrollable Polaroid Collection */}
            <div className="no-scrollbar flex-1 overflow-y-auto px-1 pb-4 pt-3">
              {!worldsLoaded ? (
                <div className="flex h-full min-h-[240px] items-center justify-center">
                  <p className="font-hand text-xl text-[#5B6F66]">Opening your storybook...</p>
                </div>
              ) : savedWorlds.length === 0 ? (
                /* Inviting starter Polaroids when no worlds are saved yet */
                <div className="grid grid-cols-2 gap-5 sm:gap-6">
                  {biomePresets.map((preset, i) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleChoosePreset(preset, false)}
                      className="polaroid-card group relative flex flex-col p-2.5 pb-3 text-center"
                      style={{ transform: `rotate(${i % 2 === 0 ? '-1.3deg' : '1.2deg'})` }}
                    >
                      <span
                        className={`washi-tape ${i % 2 === 0 ? 'washi-mint -top-2.5 left-3 -rotate-12' : 'washi-butter -top-2.5 right-3 rotate-12'}`}
                        aria-hidden="true"
                      />
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-sm bg-[#DCEBE2]">
                        <PresetPicture preset={preset} baseUrl={baseUrl} />
                      </div>
                      <span className="font-hand mt-2.5 truncate text-xl leading-tight text-[#233832]">
                        {preset.name}
                      </span>
                    </button>
                  ))}

                  <div className="col-span-2 mt-1 rounded-2xl border-2 border-dashed border-[#D7C39E] bg-[#F7ECD4]/75 px-4 py-3 text-center">
                    <p className="font-hand text-lg text-[#5B6F66]">
                      Tap a picture to start building — every world you make gets taped right onto this page!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-5 sm:gap-6">
                  {savedWorlds.map((world, index) => {
                    const tilt = POLAROID_TILTS[index % POLAROID_TILTS.length];
                    const tape = TAPE_PATTERNS[index % TAPE_PATTERNS.length];
                    const isMenuOpen = menuWorldId === world.id;
                    const isEditing = editingId === world.id;
                    const isConfirmDelete = confirmDeleteId === world.id;

                    return (
                      <div
                        key={world.id}
                        className="polaroid-card relative flex flex-col p-2.5 pb-3"
                        style={{
                          transform: isMenuOpen || isEditing ? 'rotate(0deg)' : `rotate(${tilt})`,
                          zIndex: isMenuOpen || isEditing ? 30 : 1,
                        }}
                      >
                        {/* Washi Tape Strips */}
                        {(tape.position === 'top-left' || tape.position === 'both') && (
                          <span
                            className={`washi-tape washi-${tape.variant} -top-2.5 left-2 -rotate-[18deg]`}
                            aria-hidden="true"
                          />
                        )}
                        {(tape.position === 'top-right' || tape.position === 'both') && (
                          <span
                            className={`washi-tape washi-${tape.variant} -top-2.5 right-2 rotate-[18deg]`}
                            aria-hidden="true"
                          />
                        )}

                        {/* Polaroid Picture Button */}
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-sm bg-[#DCEBE2]">
                          <button
                            type="button"
                            onClick={() => openSavedWorld(world.id)}
                            className="group block h-full w-full text-left focus:outline-none"
                            aria-label={`Open ${world.name}`}
                          >
                            <img
                              src={world.thumbnailDataUrl || `${baseUrl}icons/icon-512.png`}
                              alt={world.name}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                            />
                          </button>

                          {/* Subtle size badge for 2x2 and 3x3 worlds */}
                          {world.tileSize && world.tileSize > 1 && (
                            <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full border border-[#DFCCA8] bg-[#FFF8E7]/92 px-2 py-0.5 text-[11px] font-extrabold text-[#233832] shadow-sm">
                              {world.tileSize}×{world.tileSize}
                            </span>
                          )}

                          {/* Subtle single corner options button (keeps admin clutter off the card) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                              setEditingId(null);
                              setMenuWorldId((curr) => (curr === world.id ? null : world.id));
                            }}
                            aria-label={`Options for ${world.name}`}
                            aria-expanded={isMenuOpen}
                            className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#DFCCA8] bg-[#FFF8E7]/92 text-[#233832] shadow-sm transition hover:bg-[#FFFDF8] active:scale-95"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Handwritten Polaroid Caption / Inline Rename */}
                        <div className="mt-2 min-h-[28px] px-0.5 text-center">
                          {isEditing ? (
                            <div
                              className="flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitRename();
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                autoFocus
                                maxLength={36}
                                aria-label="Rename world"
                                className="w-full rounded-lg border-2 border-[#4D8F5B] bg-white px-2 py-0.5 text-sm font-bold text-[#233832] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void commitRename()}
                                aria-label="Save name"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4D8F5B] text-white"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSavedWorld(world.id)}
                              className="font-hand w-full truncate text-center text-[17px] leading-snug text-[#233832] hover:text-[#3D7A68]"
                            >
                              {world.name}
                            </button>
                          )}
                        </div>

                        {/* Compact Stitched Paper Action Popover */}
                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="storybook-surface drawer-enter-up absolute right-2 top-12 z-40 flex w-[156px] flex-col gap-1 rounded-2xl p-2"
                          >
                            <button
                              type="button"
                              onClick={() => beginRename(world)}
                              className="flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4E8CE]/85 px-2.5 py-1.5 text-left text-xs font-extrabold text-[#233832] transition hover:bg-[#EBDCBA]"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#3D7A68]" />
                              <span>Rename</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setMenuWorldId(null);
                                void duplicateWorldInGallery(world.id);
                              }}
                              className="flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4E8CE]/85 px-2.5 py-1.5 text-left text-xs font-extrabold text-[#233832] transition hover:bg-[#EBDCBA]"
                            >
                              <Copy className="h-3.5 w-3.5 text-[#4D8F5B]" />
                              <span>Make a copy</span>
                            </button>

                            {isConfirmDelete ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuWorldId(null);
                                  setConfirmDeleteId(null);
                                  void deleteWorldInGallery(world.id);
                                }}
                                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#E86A58] px-2.5 py-1.5 text-xs font-extrabold text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Yes, delete</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(world.id)}
                                className="flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FCEAE6] px-2.5 py-1.5 text-left text-xs font-extrabold text-[#C44C3B] transition hover:bg-[#F8DAD4]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Craft-Paper Dotted "+ Make New" Scrapbook Card */}
                  <button
                    type="button"
                    onClick={() => setIsNewModalOpen(true)}
                    className="group relative flex min-h-[168px] flex-col items-center justify-center rounded-md border-2 border-dashed border-[#C7AC82] bg-[#F2E3C6]/85 p-3 shadow-[0_4px_12px_rgba(61,49,30,0.09)] transition hover:bg-[#EFE0BF] active:scale-[0.98]"
                    style={{ transform: 'rotate(1.1deg)' }}
                  >
                    <span
                      className="washi-tape washi-coral -top-2.5 right-2 rotate-[18deg]"
                      aria-hidden="true"
                    />
                    <div className="transition duration-200 group-hover:scale-105">
                      <CraftScissorsIcon />
                    </div>
                    <span className="font-hand mt-1.5 text-[21px] leading-tight text-[#5E482C]">
                      + Make New
                    </span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ==================== POP-UP NEW WORLD CHOOSER MODAL ==================== */}
      {isNewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C382F]/50 p-4 backdrop-blur-[3px]"
          onClick={() => setIsNewModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-world-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="storybook-surface drawer-enter-up relative w-full max-w-[560px] rounded-[28px] p-5 sm:p-6"
          >
            {/* Washi tape top decorative strip */}
            <span
              className="washi-tape washi-mint -top-2.5 left-1/2 -translate-x-1/2 -rotate-2"
              aria-hidden="true"
            />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="new-world-title"
                  className="font-display text-2xl font-bold text-[#233832]"
                >
                  Start a new world
                </h2>
                <p className="text-sm font-semibold text-[#5B6F66]">{activeBiome.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                aria-label="Close"
                className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#DFCCA8] bg-[#F4E8CE] text-[#233832] transition hover:bg-[#EADBB9] active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Biome selector shown automatically once 2+ biomes are registered */}
            {biomes.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {biomes.map((b) => {
                  const active = b.id === selectedBiomeId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBiomeId(b.id)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-sm font-extrabold transition ${
                        active
                          ? 'border-[#356C41] bg-[#4D8F5B] text-[#FFFDF8]'
                          : 'border-[#DFCCA8] bg-[#F4E8CE] text-[#354B43] hover:bg-[#EADBB9]'
                      }`}
                    >
                      <BiomeIcon biome={b} className="h-4 w-4" />
                      <span>{b.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Two visual Polaroid starter choices */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {biomePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleChoosePreset(preset, true)}
                  className="polaroid-card group flex flex-col rounded-xl p-2.5 pb-3.5 text-left transition hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#DCEBE2]">
                    <PresetPicture preset={preset} baseUrl={baseUrl} />
                  </div>
                  <span className="font-display mt-2.5 text-lg font-bold text-[#233832]">
                    {preset.name}
                  </span>
                  <span className="text-xs font-semibold text-[#5B6F66]">{preset.subtitle}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== FOLLOW-UP WORLD SIZE CHOOSER MODAL ==================== */}
      {pendingPreset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C382F]/50 p-4 backdrop-blur-[3px]"
          onClick={() => setPendingPreset(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="world-size-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="storybook-surface drawer-enter-up relative w-full max-w-[660px] rounded-[28px] p-5 sm:p-6"
          >
            {/* Washi tape top decorative strip */}
            <span
              className="washi-tape washi-butter -top-2.5 left-1/2 -translate-x-1/2 rotate-2"
              aria-hidden="true"
            />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {openedSizeFromNewModal && (
                  <button
                    type="button"
                    onClick={handleBackToPresetPicker}
                    aria-label="Back to world style"
                    className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#DFCCA8] bg-[#F4E8CE] text-[#233832] transition hover:bg-[#EADBB9] active:scale-95"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}
                <div>
                  <h2
                    id="world-size-title"
                    className="font-display text-2xl font-bold text-[#233832]"
                  >
                    Pick your world size
                  </h2>
                  <p className="text-sm font-semibold text-[#5B6F66]">{pendingPreset.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingPreset(null)}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#DFCCA8] bg-[#F4E8CE] text-[#233832] transition hover:bg-[#EADBB9] active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Three visual Polaroid size choices: 1x1, 2x2, 3x3 */}
            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {WORLD_SIZE_OPTIONS.map((option) => (
                <button
                  key={option.tileSize}
                  type="button"
                  onClick={() => handleConfirmWorldSize(option.tileSize)}
                  className="polaroid-card group flex min-h-[160px] flex-col rounded-xl p-2.5 pb-3.5 text-left transition hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <div className="relative aspect-[180/124] w-full overflow-hidden rounded-lg bg-[#DCEBE2]">
                    <WorldSizeIllustration
                      tileSize={option.tileSize}
                      isWinter={getBiome(pendingPreset.biomeId).group === 'winter'}
                    />
                    <span className="absolute right-2 top-2 rounded-full border border-[#DFCCA8] bg-[#FFF8E7]/95 px-2 py-0.5 text-xs font-extrabold text-[#233832] shadow-sm">
                      {option.badge}
                    </span>
                  </div>
                  <span className="font-display mt-2.5 text-lg font-bold text-[#233832]">
                    {option.title}
                  </span>
                  <span className="text-xs font-semibold text-[#5B6F66]">{option.subtitle}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
