import gsap from "gsap";
import { useEffect, useRef } from "react";
export function Traffic({ servers, rate }: { servers: number; rate: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const overload = rate > servers * 100;
  const targets = Array.from({ length: servers }, (_, i) =>
    servers === 1 ? 210 : 30 + (i * 360) / (servers - 1),
  );
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      const delay = Math.max(0.09, 50 / rate);
      gsap.utils.toArray<SVGCircleElement>(".request").forEach((el, i) => {
        const x = targets[i % servers];
        gsap
          .timeline({
            repeat: -1,
            delay: i * delay,
            repeatDelay: Math.max(0, delay * servers * 2 - 0.9),
          })
          .fromTo(
            el,
            { attr: { cx: 210, cy: 13 }, opacity: 1 },
            { attr: { cy: 59 }, duration: 0.3, ease: "none" },
          )
          .to(el, {
            attr: { cx: x, cy: 128 },
            duration: 0.6,
            ease: "power1.inOut",
          })
          .set(el, { opacity: 0 });
      });
    }, ref);
    return () => ctx.revert();
  }, [servers, rate]);
  return (
    <svg
      ref={ref}
      className="traffic"
      viewBox="0 0 420 183"
      aria-label="Equal routing from load balancer to application servers"
      role="img"
    >
      <g stroke="#63887c" fill="none">
        <path d="M210 12V60" />
        {targets.map((x) => (
          <path key={x} d={`M210 59L${x} 128`} />
        ))}
      </g>
      {Array.from({ length: servers * 2 }, (_, i) => (
        <circle
          key={i}
          className="request"
          cx="210"
          cy="13"
          opacity={0}
          r="3.4"
          fill="#7ffac5"
        />
      ))}
      <rect
        x="142"
        y="42"
        width="136"
        height="30"
        rx="7"
        fill="#193b31"
        stroke="#509879"
      />
      <g textAnchor="middle" fontSize="13" fill="#99ffda">
        <text x="210" y="62">
          Load balancer
        </text>
        {targets.map((x, i) => (
          <g
            transform={`translate(${x} 126)`}
            key={i}
            fill={overload ? "#ffb193" : "#82eec5"}
          >
            <rect
              x="-18"
              y="-2"
              width="36"
              height="27"
              rx="4"
              stroke="currentColor"
              fill={overload ? "#493027" : "#193b31"}
            />
            <path d="M-12 7h16m-16 8h16" stroke="currentColor" />
            <circle cx="11" cy="7" r="2" />
            <circle cx="11" cy="15" r="2" />
            <text y="44">{Math.round(rate / servers)}/s</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
