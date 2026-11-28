import { useId, useState } from 'react';

const AISLE_IMAGE_SRC = '/src/assets/images/cctv_aisle_overview_1795708151234.jpg';

interface SensitiveRegion {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  role: 'customer' | 'worker';
}

// Calibrated to the exact face regions in cctv_aisle_overview_1795708151234.jpg (1600x900 viewBox)
const AISLE_SENSITIVE_REGIONS: readonly SensitiveRegion[] = [
  { id: 'c1', cx: 695, cy: 400, rx: 38, ry: 46, role: 'customer' },
  { id: 'c2', cx: 846, cy: 386, rx: 28, ry: 34, role: 'customer' },
  { id: 'c3', cx: 900, cy: 408, rx: 26, ry: 32, role: 'customer' },
  { id: 'w1', cx: 1012, cy: 418, rx: 40, ry: 48, role: 'worker' },
  { id: 'w2', cx: 1084, cy: 356, rx: 42, ry: 50, role: 'worker' },
  { id: 'w3', cx: 1286, cy: 414, rx: 46, ry: 56, role: 'worker' },
];

interface PrivacyMediaFrameProps {
  mode: 'raw' | 'transition';
}

type TransitionViewMode = 'split' | 'protected' | 'original';

export function PrivacyMediaFrame({ mode }: PrivacyMediaFrameProps) {
  const uid = useId().replace(/:/g, '');
  const [imgError, setImgError] = useState(false);
  const [viewMode, setViewMode] = useState<TransitionViewMode>('split');

  const isTransition = mode === 'transition';
  const splitX = viewMode === 'original' ? 1600 : viewMode === 'protected' ? 0 : 760;

  return (
    <div className="w-full">
      {isTransition && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-[#4B5563]">
            <span>Sensitive-region protection preview</span>
            <span className="mx-2 text-[#9CA3AF]" aria-hidden="true">
              /
            </span>
            <span className="text-[#0D9488]">Customers and workers anonymized</span>
          </div>

          <div
            role="group"
            aria-label="Privacy frame display mode"
            className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg"
          >
            {(
              [
                { id: 'split', label: 'Split Transition' },
                { id: 'protected', label: 'Privacy-Protected' },
                { id: 'original', label: 'Raw Frame' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                aria-pressed={viewMode === opt.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  viewMode === opt.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] shadow-[0_14px_40px_-20px_rgba(17,24,39,0.16)]">
        {/* Hidden native img purely for load-failure detection & accessibility */}
        <img
          src={AISLE_IMAGE_SRC}
          alt={
            mode === 'raw'
              ? 'Raw retail supermarket CCTV aisle frame showing unmasked shoppers and teal-uniformed store staff'
              : 'Retail supermarket CCTV frame transitioning from raw footage into privacy-protected footage with blurred faces'
          }
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="sr-only"
        />

        {imgError ? (
          <div className="aspect-video w-full flex items-center justify-center bg-gradient-to-br from-[#F8FAFC] to-[#E2E8F0] p-8 text-center">
            <p className="text-sm text-[#4B5563]">
              Retail aisle CCTV frame preview unavailable.
            </p>
          </div>
        ) : (
          <svg
            viewBox="0 0 1600 900"
            className="block w-full h-auto aspect-video select-none"
            role="img"
            aria-label={
              mode === 'raw'
                ? 'Raw supermarket CCTV camera view highlighting exposed personal visual details'
                : 'Supermarket CCTV frame demonstrating sensitive-region anonymization while preserving retail store context'
            }
          >
            <defs>
              <filter id={`blur-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="22" />
              </filter>

              <clipPath id={`faces-${uid}`}>
                {AISLE_SENSITIVE_REGIONS.map((r) => (
                  <ellipse key={r.id} cx={r.cx} cy={r.cy} rx={r.rx} ry={r.ry} />
                ))}
              </clipPath>

              <clipPath id={`protected-half-${uid}`}>
                <rect x={splitX} y="0" width={Math.max(0, 1600 - splitX)} height="900" />
              </clipPath>
            </defs>

            {/* Base realistic retail CCTV photograph */}
            <image
              href={AISLE_IMAGE_SRC}
              x="0"
              y="0"
              width="1600"
              height="900"
              preserveAspectRatio="xMidYMid slice"
            />

            {/* Subtle optical CCTV corner brackets */}
            <g stroke="#FFFFFF" strokeOpacity="0.72" strokeWidth="2.5" fill="none">
              <path d="M 36 80 L 36 36 L 80 36" />
              <path d="M 1520 36 L 1564 36 L 1564 80" />
              <path d="M 36 820 L 36 864 L 80 864" />
              <path d="M 1520 864 L 1564 864 L 1564 820" />
            </g>

            {mode === 'raw' && (
              <g>
                {/* Clean understated exposure callouts on raw CCTV faces */}
                {AISLE_SENSITIVE_REGIONS.map((r) => (
                  <rect
                    key={r.id}
                    x={r.cx - r.rx}
                    y={r.cy - r.ry}
                    width={r.rx * 2}
                    height={r.ry * 2}
                    rx="10"
                    fill="rgba(255, 255, 255, 0.04)"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeDasharray="6 6"
                  />
                ))}
              </g>
            )}

            {isTransition && (
              <g clipPath={`url(#protected-half-${uid})`}>
                {/* Real pixel-aligned Gaussian blur strictly over detected face regions */}
                <image
                  href={AISLE_IMAGE_SRC}
                  x="0"
                  y="0"
                  width="1600"
                  height="900"
                  preserveAspectRatio="xMidYMid slice"
                  filter={`url(#blur-${uid})`}
                  clipPath={`url(#faces-${uid})`}
                />
                {/* Crisp anonymization boundary rings */}
                {AISLE_SENSITIVE_REGIONS.map((r) => (
                  <ellipse
                    key={r.id}
                    cx={r.cx}
                    cy={r.cy}
                    rx={r.rx}
                    ry={r.ry}
                    fill="rgba(20, 184, 166, 0.08)"
                    stroke={r.role === 'worker' ? '#14B8A6' : '#2563EB'}
                    strokeWidth="2.5"
                  />
                ))}
              </g>
            )}

            {/* Split divider line when showing raw-to-protected transition */}
            {isTransition && viewMode === 'split' && (
              <g>
                <line
                  x1={splitX}
                  y1="0"
                  x2={splitX}
                  y2="900"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                />
                <line
                  x1={splitX}
                  y1="0"
                  x2={splitX}
                  y2="900"
                  stroke="#14B8A6"
                  strokeWidth="1.5"
                  strokeDasharray="8 6"
                />
              </g>
            )}
          </svg>
        )}

        {/* Quiet clean footer caption strip inside the media frame */}
        <div className="px-4 py-3 bg-white border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
          {mode === 'raw' ? (
            <>
              <span className="font-medium text-[#111827]">
                Raw retail CCTV stream · Aisle perspective
              </span>
              <span>Unprotected personal faces and identifiable details remain exposed</span>
            </>
          ) : (
            <>
              <span className="font-medium text-[#111827]">
                {viewMode === 'original'
                  ? 'Original unmasked CCTV frame'
                  : viewMode === 'protected'
                    ? 'Privacy-protected CCTV frame'
                    : 'Left: Original frame · Right: Privacy-protected frame'}
              </span>
              <span>Sensitive regions anonymized · Aisles, shelves & activity preserved</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
