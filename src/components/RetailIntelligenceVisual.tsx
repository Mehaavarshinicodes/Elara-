import { useId, useState } from 'react';

const ANALYTICS_IMAGE_SRC = '/src/assets/images/cctv_store_analytics_1795708152837.jpg';

type OverlayLayer = 'all' | 'occupancy' | 'workers' | 'flow';

interface TrackedSubject {
  id: string;
  role: 'customer' | 'worker';
  label: string;
  face: { cx: number; cy: number; rx: number; ry: number };
  box: { x: number; y: number; w: number; h: number };
}

// Calibrated to exact positions in cctv_store_analytics_1795708152837.jpg (1600x900)
const TRACKED_SUBJECTS: readonly TrackedSubject[] = [
  {
    id: 'cust-1',
    role: 'customer',
    label: 'Customer',
    face: { cx: 330, cy: 454, rx: 28, ry: 34 },
    box: { x: 266, y: 416, w: 126, h: 256 },
  },
  {
    id: 'cust-2',
    role: 'customer',
    label: 'Customer',
    face: { cx: 396, cy: 520, rx: 24, ry: 28 },
    box: { x: 364, y: 492, w: 74, h: 170 },
  },
  {
    id: 'cust-3',
    role: 'customer',
    label: 'Customer',
    face: { cx: 552, cy: 422, rx: 28, ry: 32 },
    box: { x: 496, y: 392, w: 94, h: 258 },
  },
  {
    id: 'worker-1',
    role: 'worker',
    label: 'Worker',
    face: { cx: 806, cy: 372, rx: 22, ry: 26 },
    box: { x: 758, y: 346, w: 94, h: 194 },
  },
  {
    id: 'worker-2',
    role: 'worker',
    label: 'Worker',
    face: { cx: 950, cy: 406, rx: 24, ry: 28 },
    box: { x: 912, y: 376, w: 94, h: 206 },
  },
  {
    id: 'worker-3',
    role: 'worker',
    label: 'Worker',
    face: { cx: 1126, cy: 524, rx: 30, ry: 34 },
    box: { x: 1068, y: 492, w: 120, h: 294 },
  },
  {
    id: 'worker-4',
    role: 'worker',
    label: 'Worker',
    face: { cx: 1260, cy: 514, rx: 30, ry: 34 },
    box: { x: 1210, y: 484, w: 110, h: 282 },
  },
  {
    id: 'cust-4',
    role: 'customer',
    label: 'Customer',
    face: { cx: 1412, cy: 372, rx: 22, ry: 26 },
    box: { x: 1352, y: 348, w: 80, h: 206 },
  },
  {
    id: 'cust-5',
    role: 'customer',
    label: 'Customer',
    face: { cx: 1454, cy: 388, rx: 22, ry: 26 },
    box: { x: 1396, y: 364, w: 86, h: 212 },
  },
  {
    id: 'worker-5',
    role: 'worker',
    label: 'Worker',
    face: { cx: 1528, cy: 372, rx: 22, ry: 26 },
    box: { x: 1484, y: 348, w: 84, h: 118 },
  },
];

export function RetailIntelligenceVisual() {
  const uid = useId().replace(/:/g, '');
  const [activeLayer, setActiveLayer] = useState<OverlayLayer>('all');
  const [imgError, setImgError] = useState(false);

  const showCustomers = activeLayer === 'all' || activeLayer === 'occupancy';
  const showWorkers = activeLayer === 'all' || activeLayer === 'workers';
  const showFlow = activeLayer === 'all' || activeLayer === 'flow';

  return (
    <div className="w-full">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#4B5563]">
          <span className="font-medium text-[#111827]">Illustrative example</span>
          <span className="mx-2 text-[#9CA3AF]" aria-hidden="true">
            ·
          </span>
          <span>Anonymous operational overlays on privacy-protected footage</span>
        </div>

        <div
          role="group"
          aria-label="Select illustrative analytics overlay"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg"
        >
          {(
            [
              { id: 'all', label: 'All Layers' },
              { id: 'occupancy', label: 'Counting & Occupancy' },
              { id: 'workers', label: 'Worker Classification' },
              { id: 'flow', label: 'Queue & Movement' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveLayer(tab.id)}
              aria-pressed={activeLayer === tab.id}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                activeLayer === tab.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] shadow-[0_16px_44px_-20px_rgba(17,24,39,0.16)]">
        <img
          src={ANALYTICS_IMAGE_SRC}
          alt="Illustrative privacy-protected retail store view showing anonymous customer counting, worker classification, queue zone, and movement paths"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="sr-only"
        />

        {imgError ? (
          <div className="aspect-video w-full flex items-center justify-center bg-[#F8FAFC] p-8 text-center text-sm text-[#4B5563]">
            Illustrative retail analytics preview unavailable.
          </div>
        ) : (
          <svg
            viewBox="0 0 1600 900"
            className="block w-full h-auto aspect-video select-none"
            role="img"
            aria-label="Illustrative retail intelligence overlay showing anonymous customer and worker zones with all faces blurred"
          >
            <defs>
              <filter id={`analytics-blur-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="18" />
              </filter>

              <clipPath id={`analytics-faces-${uid}`}>
                {TRACKED_SUBJECTS.map((s) => (
                  <ellipse
                    key={s.id}
                    cx={s.face.cx}
                    cy={s.face.cy}
                    rx={s.face.rx}
                    ry={s.face.ry}
                  />
                ))}
              </clipPath>

              <marker
                id={`arrow-violet-${uid}`}
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#8B5CF6" />
              </marker>
            </defs>

            {/* Base store sales floor photo */}
            <image
              href={ANALYTICS_IMAGE_SRC}
              x="0"
              y="0"
              width="1600"
              height="900"
              preserveAspectRatio="xMidYMid slice"
            />

            {/* Privacy protection applied across EVERY face before analytics */}
            <image
              href={ANALYTICS_IMAGE_SRC}
              x="0"
              y="0"
              width="1600"
              height="900"
              preserveAspectRatio="xMidYMid slice"
              filter={`url(#analytics-blur-${uid})`}
              clipPath={`url(#analytics-faces-${uid})`}
            />

            {/* Queue monitoring zone & anonymous movement flow paths */}
            {showFlow && (
              <g>
                {/* Checkout queue zone polygon */}
                <polygon
                  points="1280,470 1565,455 1590,615 1295,620"
                  fill="rgba(139, 92, 246, 0.14)"
                  stroke="#8B5CF6"
                  strokeWidth="2.5"
                  strokeDasharray="10 6"
                />
                <rect
                  x="1310"
                  y="588"
                  width="224"
                  height="32"
                  rx="6"
                  fill="rgba(255, 255, 255, 0.95)"
                  stroke="#E5E7EB"
                  strokeWidth="1.5"
                />
                <text
                  x="1422"
                  y="609"
                  textAnchor="middle"
                  fill="#6D28D9"
                  fontSize="16"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Checkout Queue Zone
                </text>

                {/* Subtle movement trajectory curves along aisles */}
                <path
                  d="M 290 730 C 370 790, 560 805, 810 755 C 945 728, 1020 650, 1045 555"
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="3.5"
                  strokeDasharray="12 8"
                  markerEnd={`url(#arrow-violet-${uid})`}
                />
                <path
                  d="M 790 610 C 865 615, 920 555, 930 475"
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="3"
                  strokeDasharray="10 7"
                  markerEnd={`url(#arrow-violet-${uid})`}
                />
              </g>
            )}

            {/* Anonymous Customer & Worker classification bounding boxes (no personal IDs) */}
            {TRACKED_SUBJECTS.map((s) => {
              const visible =
                (s.role === 'customer' && showCustomers) ||
                (s.role === 'worker' && showWorkers);
              if (!visible) return null;
              const stroke = s.role === 'worker' ? '#14B8A6' : '#2563EB';
              const labelBg = s.role === 'worker' ? '#0D9488' : '#2563EB';
              const badgeWidth = s.role === 'worker' ? 76 : 94;
              const placeBottom = s.id === 'cust-5';
              const badgeY = placeBottom ? s.box.y + s.box.h + 4 : s.box.y - 26;
              return (
                <g key={s.id}>
                  <rect
                    x={s.box.x}
                    y={s.box.y}
                    width={s.box.w}
                    height={s.box.h}
                    rx="8"
                    fill={
                      s.role === 'worker'
                        ? 'rgba(20, 184, 166, 0.06)'
                        : 'rgba(37, 99, 235, 0.06)'
                    }
                    stroke={stroke}
                    strokeWidth="2.5"
                  />
                  <rect
                    x={s.box.x}
                    y={badgeY}
                    width={badgeWidth}
                    height="24"
                    rx="4"
                    fill={labelBg}
                  />
                  <text
                    x={s.box.x + badgeWidth / 2}
                    y={badgeY + 17}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="14"
                    fontWeight="600"
                    fontFamily="DM Sans, sans-serif"
                  >
                    {s.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* Quiet illustrative summary strip */}
        <div className="px-4 py-3.5 bg-white border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-4 text-xs text-[#4B5563]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB]" aria-hidden="true" />
              <span>Anonymous customer presence</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#14B8A6]" aria-hidden="true" />
              <span>Staff uniform classification</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]" aria-hidden="true" />
              <span>Zone queue & movement flow</span>
            </span>
          </div>
          <span className="text-[#6B7280]">
            Illustrative visualization only — no personal identities stored
          </span>
        </div>
      </div>
    </div>
  );
}
