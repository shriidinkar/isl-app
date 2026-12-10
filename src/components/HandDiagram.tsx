import { getFingerspellSpec } from "../data/fingerspelling";

interface HandDiagramProps {
  mode: "fingerspell" | "sign";
  char?: string;
  gloss?: string;
  category?: string;
  isQuestion?: boolean;
}

function renderHand(
  fingers: [number, number, number, number, number],
  cx: number,
  cy: number,
  mirror: boolean,
  accentColor: string
) {
  const dir = mirror ? -1 : 1;
  // Finger anchor offsets relative to palm center
  const bases = [
    { x: cx - 28 * dir, y: cy + 8, angle: -42 * dir, len: 34 }, // thumb
    { x: cx - 17 * dir, y: cy - 22, angle: -8 * dir, len: 46 }, // index
    { x: cx - 4 * dir, y: cy - 25, angle: 0, len: 50 }, // middle
    { x: cx + 9 * dir, y: cy - 23, angle: 7 * dir, len: 45 }, // ring
    { x: cx + 21 * dir, y: cy - 17, angle: 16 * dir, len: 36 }, // pinky
  ];

  return (
    <g>
      {/* Palm */}
      <rect
        x={cx - 26}
        y={cy - 22}
        width={52}
        height={54}
        rx={16}
        fill="#1E293B"
        stroke="#475569"
        strokeWidth={2}
      />
      {/* Wrist */}
      <rect
        x={cx - 15}
        y={cy + 28}
        width={30}
        height={24}
        rx={6}
        fill="#1E293B"
        stroke="#334155"
        strokeWidth={1.5}
      />
      {/* Fingers */}
      {bases.map((b, idx) => {
        const ext = fingers[idx];
        const length = 12 + ext * b.len;
        const rad = ((b.angle - 90) * Math.PI) / 180;
        const tipX = b.x + Math.cos(rad) * length;
        const tipY = b.y + Math.sin(rad) * length;
        const isActive = ext >= 0.6;
        return (
          <g key={idx}>
            <line
              x1={b.x}
              y1={b.y}
              x2={tipX}
              y2={tipY}
              stroke={isActive ? accentColor : "#475569"}
              strokeWidth={idx === 0 ? 11 : 9}
              strokeLinecap="round"
            />
            <circle
              cx={tipX}
              cy={tipY}
              r={idx === 0 ? 4.5 : 3.5}
              fill={isActive ? "#93C5FD" : "#64748B"}
            />
          </g>
        );
      })}
    </g>
  );
}

export function HandDiagram({
  mode,
  char,
  gloss,
  category = "misc",
  isQuestion = false,
}: HandDiagramProps) {
  if (mode === "fingerspell" && char) {
    const spec = getFingerspellSpec(char);
    const twoHanded = spec.mode === "two-handed" && spec.leftFingers;
    const hasPhoto = /^[A-Z]$/.test(spec.char);

    return (
      <div className="flex flex-col items-center justify-center w-full h-full px-6 py-4 select-none">
        <div className="flex items-center justify-center gap-4 w-full max-w-[420px]">
          <svg
            viewBox="0 0 320 200"
            className="w-full max-w-[280px] h-auto"
            role="img"
            aria-label={`Fingerspelling posture for ${spec.char}`}
          >
            <defs>
              <radialGradient id="stageGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="160" cy="105" r="88" fill="url(#stageGlow)" />

            {twoHanded && spec.leftFingers ? (
              <>
                {renderHand(spec.leftFingers, 108, 118, true, "#38BDF8")}
                {renderHand(spec.rightFingers, 212, 118, false, "#3B82F6")}
                <path
                  d="M 134 92 Q 160 72 186 92"
                  fill="none"
                  stroke="#60A5FA"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <circle cx="160" cy="82" r="4" fill="#93C5FD" />
              </>
            ) : (
              renderHand(spec.rightFingers, 160, 118, false, "#3B82F6")
            )}

            <text
              x="24"
              y="34"
              fill="#94A3B8"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              {spec.mode === "two-handed" ? "TWO-HANDED ISL" : "ONE-HANDED"}
            </text>
            <text
              x="296"
              y="38"
              textAnchor="end"
              fill="#F8FAFC"
              fontSize="26"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
            >
              {spec.char}
            </text>
          </svg>

          {hasPhoto && (
            <div className="shrink-0 flex flex-col items-center gap-1.5 bg-slate-900/90 border border-slate-700 rounded-lg p-2">
              <img
                src={`/fingerspell/${spec.char}.jpg`}
                alt={`ISL dataset reference for letter ${spec.char}`}
                width={72}
                height={72}
                referrerPolicy="no-referrer"
                className="w-[72px] h-[72px] rounded object-cover border border-slate-700"
              />
              <span className="text-[10px] font-mono text-slate-400">
                Dataset Ref
              </span>
            </div>
          )}
        </div>

        <div className="mt-2 text-center max-w-sm">
          <p className="text-sm font-medium text-slate-100">{spec.cue}</p>
          <p className="text-xs text-slate-400 mt-0.5">{spec.contactNote}</p>
        </div>
      </div>
    );
  }

  // Sign stage schematic for unclipped vocabulary words
  const motionHint =
    category === "time" || category === "day"
      ? "Time axis: forward (future) / shoulder-back (past)"
      : category === "question"
        ? "Palms upturned with raised-eyebrow non-manual cue"
        : category === "verb"
          ? "Directional action stroke in neutral signing space"
          : category === "greetings"
            ? "Polite chest-to-viewer greeting arc"
            : "Standard signing space (chin to upper chest)";

  return (
    <div className="flex flex-col items-center justify-center w-full h-full px-6 py-4 select-none">
      <svg
        viewBox="0 0 320 190"
        className="w-full max-w-[290px] h-auto"
        role="img"
        aria-label={`ISL signing space schematic for ${gloss ?? "sign"}`}
      >
        <defs>
          <radialGradient id="signAura" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="160" cy="100" r="84" fill="url(#signAura)" />

        {/* Signing frame silhouette */}
        <circle
          cx="160"
          cy="48"
          r="20"
          fill="#1E293B"
          stroke={isQuestion ? "#F59E0B" : "#475569"}
          strokeWidth="2"
        />
        {isQuestion && (
          <path
            d="M 148 39 Q 154 34 158 39 M 162 39 Q 166 34 172 39"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
        <path
          d="M 114 148 C 114 96, 134 78, 160 78 C 186 78, 206 96, 206 148"
          fill="#1E293B"
          stroke="#475569"
          strokeWidth="2"
        />

        {/* Dynamic motion arcs */}
        {category === "time" || category === "day" ? (
          <path
            d="M 196 92 C 230 78, 245 104, 218 122"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="5 4"
          />
        ) : (
          <>
            <path
              d="M 102 114 Q 120 88 142 104"
              fill="none"
              stroke="#60A5FA"
              strokeWidth="2"
              strokeDasharray="4 4"
            />
            <path
              d="M 218 114 Q 200 88 178 104"
              fill="none"
              stroke="#60A5FA"
              strokeWidth="2"
              strokeDasharray="4 4"
            />
          </>
        )}

        {/* Active hand nodes */}
        <circle cx="136" cy="108" r="10" fill="#2563EB" fillOpacity="0.85" stroke="#93C5FD" strokeWidth="1.5" />
        <circle cx="184" cy="108" r="10" fill="#2563EB" fillOpacity="0.85" stroke="#93C5FD" strokeWidth="1.5" />
      </svg>

      <div className="mt-1 text-center">
        <p className="text-xs text-slate-300">{motionHint}</p>
        <p className="text-[11px] text-slate-400 mt-1">
          Upload an .mp4 clip in Vocabulary to replace this schematic with video playback
        </p>
      </div>
    </div>
  );
}
