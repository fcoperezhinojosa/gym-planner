"use client";

import { useId, type ReactNode } from "react";
import type { CelebrationAnimationId } from "@/lib/workout-celebration";
import { cx } from "./ui";

function CircleShell({ className, children }: { className?: string; children: ReactNode }) {
  const clipId = useId();
  return (
    <svg viewBox="0 0 160 160" className={cx("gp-celeb-emblem", className)} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="80" cy="80" r="56" />
        </clipPath>
      </defs>
      <circle cx="80" cy="80" r="65" fill="none" stroke="rgba(169,186,255,0.22)" strokeWidth="5.5" />
      <g transform="translate(80, 80)">
        <g className="gp-c-orbit">
          <circle
            cx="0"
            cy="0"
            r="65"
            fill="none"
            stroke="#4ade80"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray="122 287"
            transform="rotate(-90)"
          />
          <circle
            cx="0"
            cy="0"
            r="65"
            fill="none"
            stroke="#2f55f4"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray="78 331"
            transform="rotate(65)"
          />
          <circle
            cx="0"
            cy="0"
            r="65"
            fill="none"
            stroke="#a9baff"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray="32 377"
            transform="rotate(175)"
          />
        </g>
      </g>
      <circle cx="80" cy="80" r="56" fill="#101a3d" stroke="rgba(169,186,255,0.18)" strokeWidth="1.5" />
      <g clipPath={`url(#${clipId})`}>{children}</g>
    </svg>
  );
}

function SquircleShell({ className, children }: { className?: string; children: ReactNode }) {
  const uid = useId();
  const gradId = `${uid}-grad`;
  const clipId = `${uid}-clip`;
  return (
    <svg viewBox="0 0 160 160" className={cx("gp-celeb-emblem", className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3f66f5" />
          <stop offset="100%" stopColor="#2243d8" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="22" y="22" width="116" height="116" rx="28" />
        </clipPath>
      </defs>
      <rect x="13" y="13" width="134" height="134" rx="35" fill="none" stroke="rgba(169,186,255,0.22)" strokeWidth="4" />
      <rect
        className="gp-c-sq-trace"
        x="13"
        y="13"
        width="134"
        height="134"
        rx="35"
        fill="none"
        stroke="#4ade80"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray="146 330"
      />
      <rect x="22" y="22" width="116" height="116" rx="28" fill={`url(#${gradId})`} />
      <path d="M 32 44 Q 80 25 128 44" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2" strokeLinecap="round" />
      <g clipPath={`url(#${clipId})`}>{children}</g>
    </svg>
  );
}

export function CelebrationEmblem({
  id,
  className = "h-[168px] w-[168px]",
}: {
  id: CelebrationAnimationId;
  className?: string;
}) {
  switch (id) {
    case "went-to-the-gym":
      return (
        <CircleShell className={className}>
          <g stroke="#2f55f4" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round">
            <line x1="28" y1="42" x2="46" y2="54" />
            <line x1="132" y1="42" x2="114" y2="54" />
            <line x1="24" y1="82" x2="40" y2="82" stroke="#4ade80" strokeOpacity="0.55" />
            <line x1="136" y1="82" x2="120" y2="82" stroke="#4ade80" strokeOpacity="0.55" />
          </g>
          <g className="gp-c1-nod">
            <path d="M 54 88 Q 67 80 80 80 Q 93 80 106 88 L 99 142 L 61 142 Z" fill="#ffffff" />
            <path d="M 64 83 L 72 83 Q 80 93 88 83 L 96 83 L 97 142 L 63 142 Z" fill="#2f55f4" />
            <rect x="75" y="70" width="10" height="10" rx="3" fill="#ffffff" />
            <circle cx="80" cy="59" r="12" fill="#ffffff" />
            <path d="M 68.5 54.5 Q 80 50.5 91.5 54.5" fill="none" stroke="#2f55f4" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 74.5 62 Q 80 67.5 85.5 62" fill="none" stroke="#101a3d" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <g className="gp-c1-gunL">
            <path d="M 55 96 L 43 108 L 54 114" fill="none" stroke="#ffffff" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="44" y="96" width="16" height="18" rx="7" fill="#ffffff" stroke="#101a3d" strokeWidth="1.6" />
            <rect x="49" y="84" width="6.5" height="14" rx="3.2" fill="#ffffff" />
            <circle cx="52" cy="105" r="4" fill="#a9baff" />
          </g>
          <g className="gp-c1-gunR">
            <path d="M 105 96 L 117 108 L 106 114" fill="none" stroke="#ffffff" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="100" y="96" width="16" height="18" rx="7" fill="#ffffff" stroke="#101a3d" strokeWidth="1.6" />
            <rect x="104.5" y="84" width="6.5" height="14" rx="3.2" fill="#ffffff" />
            <circle cx="108" cy="105" r="4" fill="#a9baff" />
          </g>
          <g className="gp-c-spark1" stroke="#4ade80" strokeWidth="2.6" strokeLinecap="round">
            <line x1="44" y1="78" x2="38" y2="72" />
            <line x1="52" y1="75" x2="52" y2="68" stroke="#a9baff" />
          </g>
          <g className="gp-c-spark2" stroke="#4ade80" strokeWidth="2.6" strokeLinecap="round">
            <line x1="116" y1="78" x2="122" y2="72" />
            <line x1="108" y1="75" x2="108" y2="68" stroke="#a9baff" />
          </g>
        </CircleShell>
      );

    case "carried-the-boats":
      return (
        <CircleShell className={className}>
          <line x1="42" y1="126" x2="118" y2="126" stroke="#a9baff" strokeOpacity="0.3" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 73 104 L 68 125 M 87 104 L 92 125" stroke="#dce4ff" strokeWidth="7" strokeLinecap="round" />
          <g className="gp-c3-boat">
            <rect x="69" y="81" width="22" height="24" rx="7" fill="#2f55f4" />
            <circle cx="80" cy="70" r="8.5" fill="#ffffff" />
            <path d="M 69 83 L 58 70 L 58 55" fill="none" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 91 83 L 102 70 L 102 55" fill="none" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 34 48 L 126 48 L 116 61 Q 80 65 44 61 Z" fill="#ffffff" />
            <path d="M 41 53 L 119 53 L 114 59 Q 80 62 46 59 Z" fill="#2f55f4" />
            <line x1="44" y1="45" x2="116" y2="45" stroke="#a9baff" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="60" y1="36" x2="108" y2="54" stroke="#4ade80" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="56" cy="34.5" rx="6" ry="3" transform="rotate(20 56 34.5)" fill="#4ade80" />
          </g>
          <circle className="gp-c3-drop1" cx="44" cy="66" r="2.5" fill="#a9baff" />
          <circle className="gp-c3-drop2" cx="116" cy="66" r="2.5" fill="#4ade80" />
          <circle className="gp-c3-drop3" cx="52" cy="72" r="2" fill="#ffffff" />
        </CircleShell>
      );

    case "escaped-matrix":
      return (
        <SquircleShell className={className}>
          <g stroke="#4ade80" strokeLinecap="round">
            <line className="gp-c4-r1" x1="36" y1="46" x2="36" y2="66" strokeWidth="3" />
            <line className="gp-c4-r2" x1="52" y1="38" x2="52" y2="54" strokeWidth="2.5" stroke="#a9baff" />
            <line className="gp-c4-r3" x1="122" y1="42" x2="122" y2="64" strokeWidth="3" />
            <line className="gp-c4-r1" x1="110" y1="52" x2="110" y2="66" strokeWidth="2.2" stroke="#a9baff" />
          </g>
          <path d="M 70 88 Q 88 82 106 88 L 102 140 L 74 140 Z" fill="#ffffff" />
          <path d="M 78 86 L 84 86 Q 88 94 92 86 L 98 86 L 98 140 L 78 140 Z" fill="#101a3d" opacity="0.28" />
          <circle cx="88" cy="68" r="12" fill="#ffffff" />
          <rect x="76" y="63" width="24" height="7" rx="3" fill="#101a3d" />
          <line x1="79" y1="65.5" x2="86" y2="65.5" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="90" y1="65.5" x2="97" y2="65.5" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M 104 94 L 116 102 L 116 90" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="112" y="81" width="6" height="10" rx="3" fill="#4ade80" />
          <g className="gp-c4-chop">
            <path d="M 72 94 L 54 88" fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
            <circle cx="52" cy="87" r="4.5" fill="#ffffff" />
          </g>
          <g transform="translate(46, 72)">
            <g className="gp-c4-croissant">
              <path d="M -10 2 Q 0 -12 10 2 Q 0 -2 -10 2 Z" fill="#a9baff" stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
              <line x1="-4" y1="-4" x2="-2" y2="-1" stroke="#101a3d" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="4" y1="-4" x2="2" y2="-1" stroke="#101a3d" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          </g>
        </SquircleShell>
      );

    case "absolute-cinema":
      return (
        <CircleShell className={className}>
          <polygon className="gp-c5-beam" points="80,22 46,136 114,136" fill="#2f55f4" />
          <polygon className="gp-c5-beam" points="34,30 62,136 92,136" fill="#a9baff" opacity="0.18" />
          <polygon className="gp-c5-beam" points="126,30 98,136 68,136" fill="#4ade80" opacity="0.14" />
          <path d="M 46 98 A 38 38 0 0 1 54 46" fill="none" stroke="#4ade80" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="6 5" />
          <path d="M 114 98 A 38 38 0 0 0 106 46" fill="none" stroke="#4ade80" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="6 5" />
          <circle cx="80" cy="64" r="10.5" fill="#ffffff" />
          <path d="M 60 82 Q 80 76 100 82 L 95 140 L 65 140 Z" fill="#ffffff" />
          <path d="M 68 80 L 74 80 Q 80 88 86 80 L 92 80 L 92 140 L 68 140 Z" fill="#2f55f4" />
          <g className="gp-c5-handsL">
            <path d="M 62 86 L 46 98 L 43 76" fill="none" stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="43" cy="72" r="5" fill="#a9baff" />
          </g>
          <g className="gp-c5-handsR">
            <path d="M 98 86 L 114 98 L 117 76" fill="none" stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="117" cy="72" r="5" fill="#a9baff" />
          </g>
          <path className="gp-c-spark1" d="M 80 35 L 82 40 L 87 42 L 82 44 L 80 49 L 78 44 L 73 42 L 78 40 Z" fill="#4ade80" />
        </CircleShell>
      );

    case "protein-unlocked":
      return (
        <SquircleShell className={className}>
          <polygon className="gp-c-pulse" points="80,24 58,136 102,136" fill="#4ade80" opacity="0.16" />
          <path className="gp-c-rise1" d="M 38 96 L 44 89 L 50 96" fill="none" stroke="#4ade80" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <path className="gp-c-rise2" d="M 110 92 L 116 85 L 122 92" fill="none" stroke="#4ade80" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <path className="gp-c-rise3" d="M 42 72 L 47 66 L 52 72" fill="none" stroke="#a9baff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="80" cy="84" r="9.5" fill="#ffffff" />
          <path d="M 63 99 Q 80 93 97 99 L 93 140 L 67 140 Z" fill="#ffffff" />
          <path d="M 70 97 L 75 97 Q 80 104 85 97 L 90 97 L 90 140 L 70 140 Z" fill="#101a3d" opacity="0.28" />
          <path d="M 64 101 L 52 114" stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round" />
          <g className="gp-c6-shaker">
            <path d="M 94 100 L 96 76 L 82 62" fill="none" stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
            <g transform="translate(80,48)">
              <rect x="-10" y="-12" width="20" height="28" rx="5" fill="#101a3d" stroke="#ffffff" strokeWidth="2" />
              <rect x="-6.5" y="-2" width="13" height="14" rx="2.5" fill="#4ade80" />
              <rect x="-11" y="-17" width="22" height="6.5" rx="2.5" fill="#ffffff" />
              <rect x="-3.5" y="-22" width="7" height="5" rx="2" fill="#a9baff" />
            </g>
          </g>
        </SquircleShell>
      );

    case "over-9000":
      return (
        <CircleShell className={className}>
          <path className="gp-c11-aura" d="M 80 30 L 94 52 L 108 48 L 106 74 L 118 88 L 106 122 L 54 122 L 42 88 L 54 74 L 52 48 L 66 52 Z" fill="#2f55f4" opacity="0.55" />
          <path className="gp-c11-aura" d="M 80 42 L 90 60 L 100 58 L 98 80 L 106 94 L 98 122 L 62 122 L 54 94 L 62 80 L 60 58 L 70 60 Z" fill="#4ade80" opacity="0.32" />
          <g transform="translate(42, 66)">
            <g className="gp-c11-plate1">
              <circle cx="0" cy="0" r="10" fill="#ffffff" />
              <circle cx="0" cy="0" r="6" fill="none" stroke="#2f55f4" strokeWidth="2.2" />
              <circle cx="0" cy="0" r="2.5" fill="#101a3d" />
            </g>
          </g>
          <g transform="translate(118, 66)">
            <g className="gp-c11-plate2">
              <circle cx="0" cy="0" r="10" fill="#ffffff" />
              <circle cx="0" cy="0" r="6" fill="none" stroke="#2f55f4" strokeWidth="2.2" />
              <circle cx="0" cy="0" r="2.5" fill="#101a3d" />
            </g>
          </g>
          <g className="gp-c-bob">
            <path d="M 70 62 L 73 48 L 79 55 L 83 45 L 88 55 L 93 50 L 90 62 Z" fill="#4ade80" />
            <circle cx="80" cy="67" r="9" fill="#ffffff" />
            <path d="M 64 82 Q 80 76 96 82 L 92 126 L 68 126 Z" fill="#ffffff" />
            <path d="M 70 80 L 75 80 Q 80 87 85 80 L 90 80 L 90 126 L 70 126 Z" fill="#2f55f4" />
            <path d="M 65 85 L 54 102 L 64 110" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 95 85 L 106 102 L 96 110" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </CircleShell>
      );

    case "stairs-tomorrow":
      return (
        <CircleShell className={className}>
          <path d="M 38 126 L 38 112 L 66 112 L 66 96 L 96 96 L 96 80 L 126 80 L 126 126 Z" fill="#2f55f4" opacity="0.65" />
          <path d="M 38 112 L 66 112 M 66 96 L 96 96 M 96 80 L 126 80" stroke="#a9baff" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="translate(76, 78)">
            <g className="gp-c15-wobble">
              <circle cx="0" cy="-16" r="7.5" fill="#ffffff" />
              <rect x="-8" y="-6" width="16" height="20" rx="6" fill="#ffffff" />
              <rect x="-5" y="-5" width="10" height="17" rx="3" fill="#2f55f4" />
              <path d="M -4 14 L -9 27 M 4 14 L 11 23" stroke="#dce4ff" strokeWidth="5.5" strokeLinecap="round" />
              <path d="M -7 -2 L -14 -16 M 7 -2 L 14 -16" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
              <path d="M -10 -34 L 10 -34 L 7 -21 L -7 -21 Z" fill="#4ade80" />
              <rect x="-6" y="-21" width="12" height="3.5" rx="1.5" fill="#ffffff" />
            </g>
          </g>
          <path className="gp-c-spark2" d="M 102 48 Q 106 54 102 58 Q 98 54 102 48 Z" fill="#a9baff" />
        </CircleShell>
      );

    case "champion-belt":
      return (
        <SquircleShell className={className}>
          <path className="gp-c-spark1" d="M 42 48 L 44 53 L 49 55 L 44 57 L 42 62 L 40 57 L 35 55 L 40 53 Z" fill="#4ade80" />
          <path className="gp-c-spark2" d="M 118 46 L 120 51 L 125 53 L 120 55 L 118 60 L 116 55 L 111 53 L 116 51 Z" fill="#ffffff" />
          <path className="gp-c-spark3" d="M 114 112 L 115.5 116 L 119.5 117.5 L 115.5 119 L 114 123 L 112.5 119 L 108.5 117.5 L 112.5 116 Z" fill="#a9baff" />
          <g className="gp-c16-belt">
            <path d="M 24 72 Q 80 62 136 72 L 136 98 Q 80 108 24 98 Z" fill="#101a3d" />
            <rect x="34" y="75" width="16" height="20" rx="5" fill="#a9baff" />
            <rect x="110" y="75" width="16" height="20" rx="5" fill="#a9baff" />
            <rect x="56" y="60" width="48" height="48" rx="14" fill="#ffffff" stroke="#101a3d" strokeWidth="2.5" />
            <rect x="62" y="66" width="36" height="36" rx="9" fill="#4ade80" />
            <rect x="71" y="81.5" width="18" height="5" rx="2" fill="#101a3d" />
            <rect x="67" y="76" width="5" height="16" rx="2" fill="#101a3d" />
            <rect x="88" y="76" width="5" height="16" rx="2" fill="#101a3d" />
          </g>
        </SquircleShell>
      );

    case "iron-science":
      return (
        <CircleShell className={className}>
          <ellipse cx="80" cy="84" rx="44" ry="18" transform="rotate(-24 80 84)" fill="none" stroke="#a9baff" strokeOpacity="0.35" strokeWidth="2" />
          <ellipse cx="80" cy="84" rx="44" ry="18" transform="rotate(24 80 84)" fill="none" stroke="#2f55f4" strokeOpacity="0.55" strokeWidth="2" />
          <circle className="gp-c17-b1" cx="76" cy="54" r="3.5" fill="#4ade80" />
          <circle className="gp-c17-b2" cx="85" cy="48" r="2.8" fill="#a9baff" />
          <circle className="gp-c17-b3" cx="80" cy="44" r="2.2" fill="#ffffff" />
          <g className="gp-c-bob">
            <path d="M 71 46 L 89 46 L 89 66 L 107 104 Q 110 112 101 112 L 59 112 Q 50 112 53 104 L 71 66 Z" fill="#ffffff" />
            <rect x="67" y="42" width="26" height="6" rx="3" fill="#a9baff" />
            <path d="M 64 86 Q 80 92 96 86 L 103 103 Q 105 108 99 108 L 61 108 Q 55 108 57 103 Z" fill="#2f55f4" />
            <path d="M 64 86 Q 80 92 96 86 Q 80 81 64 86 Z" fill="#4ade80" />
            <line x1="73" y1="98" x2="87" y2="98" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
            <rect x="70" y="93" width="3.5" height="10" rx="1.5" fill="#ffffff" />
            <rect x="86.5" y="93" width="3.5" height="10" rx="1.5" fill="#ffffff" />
          </g>
        </CircleShell>
      );

    case "cum-laude":
      return (
        <SquircleShell className={className}>
          <g transform="translate(80,104)">
            <rect x="-34" y="-11" width="68" height="22" rx="11" fill="#ffffff" />
            <circle cx="-30" cy="0" r="8" fill="#dce4ff" />
            <rect x="-6" y="-12" width="12" height="24" rx="3" fill="#101a3d" />
            <circle cx="0" cy="0" r="6" fill="#4ade80" />
          </g>
          <g transform="translate(80, 62)">
            <g className="gp-c18-cap">
              <polygon points="0,-18 36,-4 0,10 -36,-4" fill="#ffffff" />
              <path d="M -20 4 L -20 18 Q 0 26 20 18 L 20 4 L 0 12 Z" fill="#101a3d" />
              <circle cx="0" cy="-4" r="3" fill="#4ade80" />
              <g transform="translate(26, -1)">
                <g className="gp-c18-tassel">
                  <line x1="0" y1="0" x2="0" y2="20" stroke="#4ade80" strokeWidth="3.2" strokeLinecap="round" />
                  <circle cx="0" cy="22" r="4" fill="#4ade80" />
                </g>
              </g>
            </g>
          </g>
          <circle className="gp-c-spark1" cx="40" cy="50" r="3" fill="#4ade80" />
          <circle className="gp-c-spark2" cx="122" cy="52" r="3" fill="#ffffff" />
        </SquircleShell>
      );

    case "spartan-mode":
      return (
        <CircleShell className={className}>
          <rect x="44" y="114" width="72" height="10" rx="5" fill="#2f55f4" />
          <rect x="52" y="103" width="56" height="9" rx="4.5" fill="#a9baff" />
          <g className="gp-c-bob">
            <path className="gp-c19-plume" d="M 64 56 Q 74 28 106 34 Q 112 52 98 66 Q 94 50 76 52 Z" fill="#4ade80" />
            <path d="M 56 76 A 24 24 0 0 1 104 76 L 101 102 L 87 102 L 87 82 L 73 82 L 73 102 L 59 102 Z" fill="#ffffff" />
            <rect x="64" y="72" width="32" height="7" rx="3" fill="#101a3d" />
            <rect x="76.5" y="72" width="7" height="24" rx="3" fill="#101a3d" />
            <path d="M 60 64 Q 80 58 100 64" fill="none" stroke="#2f55f4" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <path className="gp-c-spark1" d="M 44 64 L 46 68 L 50 70 L 46 72 L 44 76 L 42 72 L 38 70 L 42 68 Z" fill="#4ade80" />
        </CircleShell>
      );

    case "dopamine-zen":
      return (
        <SquircleShell className={className}>
          <circle className="gp-c-pulse" cx="80" cy="48" r="14" fill="#4ade80" opacity="0.22" />
          <path d="M 73 48 L 78 53 L 88 43" fill="none" stroke="#4ade80" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <g className="gp-c20-cloud">
            <circle cx="80" cy="76" r="11" fill="#ffffff" />
            <rect x="70" y="72" width="20" height="6" rx="3" fill="#101a3d" />
            <path d="M 76 81 Q 80 84 84 81" fill="none" stroke="#101a3d" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M 66 90 L 58 80 L 68 74" fill="none" stroke="#dce4ff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 94 90 L 102 80 L 92 74" fill="none" stroke="#dce4ff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 46 112 Q 38 112 38 103 Q 38 94 48 93 Q 54 84 66 87 Q 76 82 88 87 Q 98 85 106 93 Q 118 93 118 103 Q 118 112 108 112 Z" fill="#ffffff" />
            <path d="M 50 108 Q 80 112 110 108" fill="none" stroke="#a9baff" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle className="gp-c-spark1" cx="44" cy="64" r="3" fill="#4ade80" />
          <circle className="gp-c-spark2" cx="116" cy="62" r="2.8" fill="#ffffff" />
        </SquircleShell>
      );
  }
}
