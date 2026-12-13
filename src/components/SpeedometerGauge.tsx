import { ChevronLeft, ChevronRight } from 'lucide-react';

interface SpeedometerGaugeProps {
  speedKmh: number;
  speedLimitKmh: number;
  label: string;
  sublabel: string;
  onPrev: () => void;
  onNext: () => void;
  onInspect?: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function SpeedometerGauge({
  speedKmh,
  speedLimitKmh,
  label,
  sublabel,
  onPrev,
  onNext,
  onInspect,
}: SpeedometerGaugeProps) {
  const isOver = speedKmh > speedLimitKmh;
  const maxScale = Math.max(140, Math.ceil((speedLimitKmh + 40) / 20) * 20);
  const ratio = Math.max(0, Math.min(1, speedKmh / maxScale));
  const loadRatio = Math.max(0.08, Math.min(1, speedKmh / Math.max(1, speedLimitKmh)));

  // Left dial: arc from -140 deg to +65 deg (RPM / load %)
  const leftStart = -142;
  const leftSpan = 204;
  const leftEnd = leftStart + leftSpan * loadRatio;
  const leftNeedle = polarToCartesian(82, 82, 42, leftEnd);

  // Right dial: arc from -62 deg to +142 deg (Speed km/h)
  const rightStart = -62;
  const rightSpan = 204;
  const rightEnd = rightStart + rightSpan * ratio;
  const rightNeedle = polarToCartesian(258, 82, 42, rightEnd);

  const leftTicks = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const rightTicks = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl bg-gradient-to-b from-[#0A0F12] to-[#0D1418] border border-[#1E282E] px-2 pt-2.5 pb-1.5 overflow-hidden">
        <svg
          viewBox="0 0 340 132"
          className="w-full h-auto block"
          role="img"
          aria-label={`${label}: ${speedKmh} km/h against ${speedLimitKmh} km/h limit`}
        >
          <defs>
            <linearGradient id="fl-dial-left" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#23D3B4" />
              <stop offset="65%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor={isOver ? '#F43F5E' : '#A78BFA'} />
            </linearGradient>
            <linearGradient id="fl-dial-right" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor={isOver ? '#F59E0B' : '#23D3B4'} />
              <stop offset="100%" stopColor={isOver ? '#F43F5E' : '#F59E0B'} />
            </linearGradient>
          </defs>

          {/* Left dial cluster: Load % */}
          <path
            d={describeArc(82, 82, 54, leftStart, leftStart + leftSpan)}
            fill="none"
            stroke="#1C272E"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d={describeArc(82, 82, 54, leftStart, Math.max(leftStart + 4, leftEnd))}
            fill="none"
            stroke="url(#fl-dial-left)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {leftTicks.map((i) => {
            const a = leftStart + (leftSpan * i) / (leftTicks.length - 1);
            const p1 = polarToCartesian(82, 82, 42, a);
            const p2 = polarToCartesian(82, 82, 47, a);
            return (
              <line
                key={`lt-${i}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={i / 8 <= loadRatio ? '#7CEBD6' : '#32414B'}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            );
          })}
          <line
            x1="82"
            y1="82"
            x2={leftNeedle.x}
            y2={leftNeedle.y}
            stroke={isOver ? '#FB7185' : '#23D3B4'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="82" cy="82" r="4" fill="#E6EEF0" />
          <text
            x="82"
            y="108"
            textAnchor="middle"
            fill="#7D8E98"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {Math.round((speedKmh / Math.max(1, speedLimitKmh)) * 100)}% LIM
          </text>

          {/* Right dial cluster: Speed km/h */}
          <path
            d={describeArc(258, 82, 54, rightStart, rightStart + rightSpan)}
            fill="none"
            stroke="#1C272E"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d={describeArc(258, 82, 54, rightStart, Math.max(rightStart + 4, rightEnd))}
            fill="none"
            stroke="url(#fl-dial-right)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {rightTicks.map((i) => {
            const a = rightStart + (rightSpan * i) / (rightTicks.length - 1);
            const p1 = polarToCartesian(258, 82, 42, a);
            const p2 = polarToCartesian(258, 82, 47, a);
            return (
              <line
                key={`rt-${i}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={i / 8 <= ratio ? (isOver ? '#FB7185' : '#FDE047') : '#32414B'}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            );
          })}
          <line
            x1="258"
            y1="82"
            x2={rightNeedle.x}
            y2={rightNeedle.y}
            stroke={isOver ? '#FB7185' : '#38BDF8'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="258" cy="82" r="4" fill="#E6EEF0" />
          <text
            x="258"
            y="108"
            textAnchor="middle"
            fill="#7D8E98"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
          >
            MAX {speedLimitKmh}
          </text>

          {/* Center digital telemetry core */}
          <rect
            x="130"
            y="36"
            width="80"
            height="62"
            rx="10"
            fill="#0F171B"
            stroke={isOver ? '#7F1D1D' : '#1E3533'}
            strokeWidth="1"
          />
          <text
            x="170"
            y="69"
            textAnchor="middle"
            fill={isOver ? '#FDA4AF' : '#F5F9FA'}
            fontSize="28"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {speedKmh}
          </text>
          <text
            x="170"
            y="84"
            textAnchor="middle"
            fill={isOver ? '#FB7185' : '#23D3B4'}
            fontSize="9"
            fontWeight="600"
            letterSpacing="0.08em"
            fontFamily="DM Sans, sans-serif"
          >
            {isOver ? 'OVERSPEED' : 'KM/H'}
          </text>

          {/* Subtle instrument baseline indicator */}
          <rect x="144" y="109" width="52" height="3.5" rx="1.75" fill="#1C272E" />
          <rect
            x="144"
            y="109"
            width={Math.max(8, Math.round(52 * Math.min(1, loadRatio)))}
            height="3.5"
            rx="1.75"
            fill={isOver ? '#F43F5E' : '#23D3B4'}
          />
        </svg>
      </div>

      {/* Selector strip to cycle live vehicle speeds */}
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous vehicle speed reading"
          className="w-6 h-6 inline-flex items-center justify-center rounded-md bg-[#1A2227] border border-[#263138] text-[#9EB0BA] hover:text-white shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <div className="min-w-0 text-center">
          <div className="font-medium text-[#E4ECEF] truncate">{label}</div>
          <div className="text-[10.5px] text-[#7D8E98] truncate">
            {sublabel}
            {onInspect ? (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={onInspect}
                  className="text-[#23D3B4] hover:underline font-medium"
                >
                  Tune limit
                </button>
              </>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next vehicle speed reading"
          className="w-6 h-6 inline-flex items-center justify-center rounded-md bg-[#1A2227] border border-[#263138] text-[#9EB0BA] hover:text-white shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
