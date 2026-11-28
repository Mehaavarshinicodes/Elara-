import { useCallback, useId, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { clampSliderPercent, stepSliderPercent } from '../scene/storeMath';

const CHECKOUT_IMAGE_SRC = '/src/assets/images/cctv_checkout_action_1795708151269.jpg';

interface AnonymizedBox {
  id: string;
  kind: 'customer' | 'worker' | 'screen';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

// Calibrated to exact face & POS terminal screen positions in cctv_checkout_action_1795708151269.jpg (1600x900)
const CHECKOUT_REGIONS: readonly AnonymizedBox[] = [
  // Store Workers (consistent teal uniforms)
  { id: 'worker-walk', kind: 'worker', cx: 265, cy: 386, rx: 34, ry: 42 },
  { id: 'worker-lane2', kind: 'worker', cx: 482, cy: 460, rx: 36, ry: 44 },
  { id: 'worker-lane1', kind: 'worker', cx: 1270, cy: 465, rx: 38, ry: 46 },

  // Customers (foreground queues & background produce aisle)
  { id: 'cust-lane2', kind: 'customer', cx: 676, cy: 382, rx: 36, ry: 44 },
  { id: 'cust-lane1-back', kind: 'customer', cx: 996, cy: 400, rx: 32, ry: 40 },
  { id: 'cust-lane1-front', kind: 'customer', cx: 1054, cy: 432, rx: 36, ry: 44 },
  { id: 'cust-lane1-right', kind: 'customer', cx: 1348, cy: 380, rx: 36, ry: 44 },
  { id: 'cust-bg-1', kind: 'customer', cx: 428, cy: 260, rx: 20, ry: 26 },
  { id: 'cust-bg-2', kind: 'customer', cx: 730, cy: 262, rx: 22, ry: 26 },
  { id: 'cust-bg-3', kind: 'customer', cx: 904, cy: 294, rx: 22, ry: 28 },
  { id: 'cust-bg-4', kind: 'customer', cx: 1090, cy: 252, rx: 20, ry: 24 },

  // Sensitive POS monitor screens
  { id: 'pos-left', kind: 'screen', cx: 38, cy: 448, rx: 46, ry: 46 },
  { id: 'pos-lane1', kind: 'screen', cx: 1188, cy: 454, rx: 32, ry: 28 },
];

export function BeforeAfterSlider() {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [sliderPercent, setSliderPercent] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [imgError, setImgError] = useState(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPercent(clampSliderPercent(rawPct));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSliderPercent((prev) => stepSliderPercent(prev, -5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSliderPercent((prev) => stepSliderPercent(prev, 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSliderPercent(4);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSliderPercent(96);
    }
  };

  const splitX = (sliderPercent / 100) * 1600;

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4B5563]">
        <div className="flex items-center gap-3">
          <span className="font-medium text-[#111827]">Left: Original retail footage</span>
          <span aria-hidden="true" className="text-[#9CA3AF]">
            |
          </span>
          <span className="font-medium text-[#0D9488]">
            Right: Privacy-protected retail footage
          </span>
        </div>
        <span className="font-[family-name:var(--font-mono)] tabular-nums text-[#4B5563]">
          Protected coverage: {Math.round(100 - sliderPercent)}%
        </span>
      </div>

      <div
        ref={containerRef}
        data-testid="before-after-slider"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] shadow-[0_18px_48px_-22px_rgba(17,24,39,0.18)] cursor-ew-resize select-none touch-none"
      >
        <img
          src={CHECKOUT_IMAGE_SRC}
          alt="Interactive comparison between original retail checkout CCTV footage and privacy-protected footage with anonymized customer and worker faces"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="sr-only"
        />

        {imgError ? (
          <div className="aspect-video w-full flex items-center justify-center bg-[#F8FAFC] p-8 text-center text-sm text-[#4B5563]">
            Checkout CCTV comparison preview unavailable.
          </div>
        ) : (
          <svg
            viewBox="0 0 1600 900"
            className="block w-full h-auto aspect-video pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <filter id={`checkout-blur-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="20" />
              </filter>

              <clipPath id={`checkout-masks-${uid}`}>
                {CHECKOUT_REGIONS.map((r) =>
                  r.kind === 'screen' ? (
                    <rect
                      key={r.id}
                      x={r.cx - r.rx}
                      y={r.cy - r.ry}
                      width={r.rx * 2}
                      height={r.ry * 2}
                      rx="8"
                    />
                  ) : (
                    <ellipse key={r.id} cx={r.cx} cy={r.cy} rx={r.rx} ry={r.ry} />
                  )
                )}
              </clipPath>

              <clipPath id={`right-protected-${uid}`}>
                <rect x={splitX} y="0" width={Math.max(0, 1600 - splitX)} height="900" />
              </clipPath>
            </defs>

            {/* LEFT + BASE: Original unblurred retail checkout footage */}
            <image
              href={CHECKOUT_IMAGE_SRC}
              x="0"
              y="0"
              width="1600"
              height="900"
              preserveAspectRatio="xMidYMid slice"
            />

            {/* RIGHT SIDE: Privacy-protected retail footage (pixel-aligned Gaussian anonymization) */}
            <g clipPath={`url(#right-protected-${uid})`}>
              <image
                href={CHECKOUT_IMAGE_SRC}
                x="0"
                y="0"
                width="1600"
                height="900"
                preserveAspectRatio="xMidYMid slice"
                filter={`url(#checkout-blur-${uid})`}
                clipPath={`url(#checkout-masks-${uid})`}
              />

              {/* Subtle anonymization region frames distinguishing protection applied to customers, workers, and POS screens */}
              {CHECKOUT_REGIONS.map((r) =>
                r.kind === 'screen' ? (
                  <rect
                    key={r.id}
                    x={r.cx - r.rx}
                    y={r.cy - r.ry}
                    width={r.rx * 2}
                    height={r.ry * 2}
                    rx="8"
                    fill="rgba(139, 92, 246, 0.1)"
                    stroke="#8B5CF6"
                    strokeWidth="2.2"
                  />
                ) : (
                  <ellipse
                    key={r.id}
                    cx={r.cx}
                    cy={r.cy}
                    rx={r.rx}
                    ry={r.ry}
                    fill={
                      r.kind === 'worker'
                        ? 'rgba(20, 184, 166, 0.1)'
                        : 'rgba(37, 99, 235, 0.08)'
                    }
                    stroke={r.kind === 'worker' ? '#14B8A6' : '#2563EB'}
                    strokeWidth="2.4"
                  />
                )
              )}
            </g>
          </svg>
        )}

        {/* Top subtle corner labels */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 px-3 py-1.5 rounded-md bg-white/92 border border-[#E5E7EB] text-xs font-medium text-[#111827] shadow-xs">
          Original retail footage
        </div>
        <div className="pointer-events-none absolute top-3.5 right-3.5 px-3 py-1.5 rounded-md bg-white/92 border border-[#E5E7EB] text-xs font-medium text-[#0D9488] shadow-xs">
          Privacy-protected retail footage
        </div>

        {/* Vertical divider & accessible slider handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(17,24,39,0.35)]"
          style={{ left: `${sliderPercent}%`, transform: 'translateX(-50%)' }}
        >
          <div
            role="slider"
            tabIndex={0}
            aria-label="Compare original and privacy-protected retail CCTV footage"
            aria-valuemin={4}
            aria-valuemax={96}
            aria-valuenow={Math.round(sliderPercent)}
            aria-valuetext={`${Math.round(100 - sliderPercent)}% privacy-protected view`}
            onKeyDown={handleKeyDown}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white border border-[#D1D5DB] shadow-md flex items-center justify-center text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <MoveHorizontal className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Clean legend beneath slider — zero pill badges */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4B5563]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-xs border border-[#2563EB] bg-[#2563EB]/15" aria-hidden="true" />
            <span>Customers anonymized</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-xs border border-[#14B8A6] bg-[#14B8A6]/15" aria-hidden="true" />
            <span>Store workers anonymized</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-xs border border-[#8B5CF6] bg-[#8B5CF6]/15" aria-hidden="true" />
            <span>Sensitive POS screens masked</span>
          </span>
        </div>
        <span>Drag handle or use arrow keys to compare · No facial recognition or identity tracking</span>
      </div>
    </div>
  );
}
