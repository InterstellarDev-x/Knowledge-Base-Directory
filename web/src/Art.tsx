import { useEffect, useRef } from "react";
import gsap from "gsap";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Server({ x, y, n = 3 }: { x: number; y: number; n?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {range(n).map((i) => (
        <g
          key={i}
          transform={`translate(0 ${-i * 32})`}
          strokeLinejoin="round"
          stroke="currentColor"
          strokeWidth="1.25"
        >
          <path fill="#142b29" d="M-58 0 0 30 0 57 -58 27Z" />
          <path fill="#0b191c" d="M0 30 58 0 58 27 0 57Z" />
          <path fill="#26433c" d="M-58 0 0 -30 58 0 0 30Z" />
          <path opacity=".55" fill="none" d="M-48 0 0 -24 48 0 0 24Z" />
          <g transform="matrix(1 .515 0 1 -52 8)">
            {range(9).map((j) => (
              <path key={j} opacity=".54" d={`M${j * 3} 0v13`} />
            ))}
            <circle
              cx="42"
              cy="7"
              r="3"
              className="glint"
              fill="currentColor"
            />
          </g>
          <g transform="matrix(1 -.515 0 1 6 34)">
            <rect x="0" y="4" width="45" height="9" fill="#091416" rx="2" />
            {range(4).map((j) => (
              <circle
                key={j}
                cx={6 + j * 5}
                cy="8.5"
                r="1"
                fill="currentColor"
              />
            ))}
          </g>
        </g>
      ))}
    </g>
  );
}
function Computer() {
  return (
    <g stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
      <path fill="#1b3632" d="M76 140 165 96 242 135 242 143 153 189 76 149Z" />
      <path fill="#2c5044" d="M76 140 166 96 242 135 153 181Z" />
      <g transform="matrix(1 .52 -1 .5 168 101)" strokeWidth="1">
        <rect width="65" height="45" rx="2" fill="#0c1d1d" />
        {range(6).map((i) => (
          <path d={`M3 ${5 + 7 * i}h59`} strokeDasharray="5 2" key={i} />
        ))}
        <rect x="20" y="49" width="25" height="16" fill="#193633" rx="2" />
      </g>
      <g transform="matrix(1 -.5 -.14 1 76 140)">
        <rect x="-5" y="-96" width="94" height="95" rx="5" fill="#1b3632" />
        <rect y="-94" width="91" height="94" rx="5" fill="#152a27" />
        <rect x="6" y="-86" width="79" height="78" rx="2" fill="#0a1517" />
        <path
          d="M16 -68l10 9 -10 9m15 0h13"
          fill="none"
          strokeWidth="4"
          className="glint"
        />
        {[42, 27, 50].map((w, i) => (
          <path
            key={i}
            opacity=".54"
            d={`M16 ${i * 7 - 39}h${w}`}
            strokeWidth="2"
          />
        ))}
      </g>
    </g>
  );
}
export function Scene({ index = 0 }: { index?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.to(".pulse", {
        x: 150,
        y: -75,
        duration: 2.2,
        ease: "none",
        repeat: -1,
        stagger: 0.54,
      });
      gsap.to(".glint", {
        opacity: 0.45,
        duration: 1.1,
        repeat: -1,
        yoyo: true,
        stagger: 0.1,
      });
    }, ref);
    return () => ctx.revert();
  }, [index]);
  return (
    <svg ref={ref} viewBox="0 0 560 250" aria-hidden="true" className="scene">
      <g stroke="currentColor" fill="none" opacity=".22">
        {range(24).map((i) => (
          <path
            key={i}
            strokeWidth=".6"
            d={`M${i * 46 - 520} 0l500 250M${i * 46} 0l-500 250`}
          />
        ))}
      </g>
      <g stroke="currentColor" fill="none" strokeLinejoin="round">
        <path
          opacity=".38"
          strokeDasharray="4 5"
          d="M-30 176l175 87 134-67 98 49 158-79 -70-35 95-48M80 20l70 35 111-55M310 116l-65-32 154-77 140 70"
        />
        <path
          strokeWidth="1.6"
          d="M-15 96l150 75 65-33 58 29 164-82 77 38 85-43M7 244l139-70M446 131l121 61"
        />
        <path
          strokeWidth="1.8"
          d="M128 188l117 58 206-103-40-20M222 171l37 18 169-85"
          opacity=".65"
        />
        {[
          [245, 246],
          [499, 123],
          [258, 167],
          [377, 245],
          [279, 196],
          [245, 84],
          [535, 166],
          [259, 189],
        ].map(([x, y]) => (
          <circle cx={x} cy={y} key={x + "-" + y} r="3.2" fill="#122922" />
        ))}
      </g>
      {range(3).map((i) => (
        <g key={i} className="pulse">
          <path
            transform={`translate(253 ${[169, 192, 242][i]})`}
            className="glint"
            fill="currentColor"
            d="M-9 0 0 -5 9 0 0 5Z"
          />
        </g>
      ))}
      <g transform="translate(0 26)">
        {index === 1 ? <Server x={157} y={111} n={2} /> : <Computer />}
      </g>
      <Server x={420} y={108} />
      {index === 1 && <Server x={468} y={160} n={2} />}
      <g fill="currentColor">
        {[
          [220, 63],
          [506, 61],
          [335, 191],
          [67, 206],
          [323, 41],
          [290, 210],
          [34, 112],
        ].map(([x, y]) => (
          <path key={x} d={`M${x - 4} ${y}h8m-4 -4v8`} stroke="currentColor" />
        ))}
      </g>
    </svg>
  );
}
function Block({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round">
      <path fill="#161820" d="M0-18 31-2 31 18 0 34 -31 18 -31-2Z" />
      <path fill="currentColor" fillOpacity=".24" d="M0-18 31-2 0 14 -31-2Z" />
      <path fill="currentColor" fillOpacity=".1" d="M-31-2 0 14 0 34 -31 18Z" />
      <path d="M0 14v20M-26 6l12 6" />
    </g>
  );
}
export function Art({ type }: { type: string }) {
  const nodes =
    type === "tree"
      ? [
          [90, 15],
          [55, 46],
          [125, 46],
          [37, 82],
          [72, 82],
          [108, 82],
          [143, 82],
        ]
      : [
          [40, 48],
          [72, 17],
          [131, 26],
          [112, 82],
          [65, 78],
        ];
  return (
    <svg
      className="art"
      viewBox="0 0 180 108"
      strokeWidth="1.8"
      stroke="currentColor"
      fill="none"
      aria-hidden="true"
    >
      {type === "globe" ? (
        <g transform="rotate(-22 90 54)">
          <circle
            cx="90"
            cy="54"
            r="41"
            fill="currentColor"
            fillOpacity=".08"
          />
          {[17, 32].map((i) => (
            <ellipse key={i} cx="90" cy="54" rx={i} ry="41" />
          ))}
          <path d="M49 54h82M55 33q35 12 70 0M55 75q35-12 70 0" />
          <path
            d="M50 46C-19 51 61 85 139 66Q172 56 130 47"
            transform="rotate(-9 90 54)"
            strokeWidth="2.6"
          />
          <circle cx="34" cy="69" r="4" fill="currentColor" />
          <circle cx="146" cy="55" r="4" fill="currentColor" />
        </g>
      ) : type === "blocks" ? (
        <>
          <Block x={57} y={56} />
          <Block x={123} y={56} />
          <Block x={90} y={26} />
        </>
      ) : type === "chip" ? (
        <g transform="translate(90 54)">
          {[0, 90, 180, 270].map((n) => (
            <g key={n} transform={`rotate(${n})`}>
              {range(5).map((i) => (
                <path key={i} d={`M${i * 11 - 22} -32v-12`} />
              ))}
            </g>
          ))}
          <rect x="-32" y="-32" width="64" height="64" rx="7" />
          <rect
            x="-22"
            y="-22"
            width="44"
            height="44"
            rx="4"
            fill="currentColor"
            fillOpacity=".16"
          />
          <path
            d="M-14 9l7-18 7 18m-11-6h8M5-9h10M10-9V9M5 9h10"
            strokeWidth="3"
          />
        </g>
      ) : type === "array" ? (
        <g transform="rotate(-12 90 54)">
          {[34, 63, 43, 78, 56, 27].map((h, i) => (
            <rect
              key={i}
              x={30 + i * 21}
              y={82 - h}
              height={h}
              width="16"
              rx="3"
              fill="currentColor"
              fillOpacity={i === 3 ? 0.55 : 0.12}
            />
          ))}
        </g>
      ) : (
        <>
          <path
            d={
              type === "tree"
                ? "M90 15 55 46 37 82M55 46 72 82M90 15 125 46 108 82M125 46 143 82"
                : "M40 48 72 17 131 26 112 82 65 78Z M72 17 112 82M65 78 131 26"
            }
          />
          {nodes.map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="10" fill="#1a1b1e" />
              <circle
                cx={x}
                cy={y}
                r="6"
                fill="currentColor"
                fillOpacity=".45"
                stroke="none"
              />
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
