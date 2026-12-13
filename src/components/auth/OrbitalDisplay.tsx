import styles from './access.module.css';

// Projected nodes on the local Natural Earth artwork (800 × 800 design space).
const relays = [
  [235, 298],
  [377, 316],
  [348, 380],
  [480, 575],
  [543, 238],
];

export function OrbitalDisplay() {
  return (
    <svg className={styles.orbit} viewBox="0 0 800 800" fill="none" aria-hidden="true">
      <image href="/orbit.webp" width="800" height="800" />
      <g stroke="currentColor" strokeWidth=".8">
        <circle cx="400" cy="400" r="270" opacity=".4" />
        <circle cx="400" cy="400" r="276" opacity=".5" strokeDasharray="1 5" strokeWidth="4" />
        <circle cx="400" cy="400" r="314" opacity=".24" />
        <circle cx="400" cy="400" r="350" opacity=".23" strokeDasharray="2 8" />
        <g className={styles.rings}>
          <circle cx="400" cy="400" r="289" strokeDasharray="170 54 24 6 5 92" opacity=".54" />
          <circle cx="400" cy="400" r="293" strokeDasharray="7 3 2 3 40 405" strokeWidth="3" />
          <circle
            cx="400"
            cy="400"
            r="317"
            strokeDasharray="1 4 1 4 1 4 1 4 1 105"
            strokeWidth="7"
            opacity=".6"
          />
        </g>
        <path d="M400 24v87M400 689v87M24 400h90M686 400h90" strokeDasharray="2 4" opacity=".65" />
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 400 400)`}>
            <path d="M394 79h12m-6-6v12" />
            <path d="M395 100h10l-5 7Z" fill="currentColor" />
          </g>
        ))}
        <g transform="rotate(-22 400 400)">
          <ellipse cx="400" cy="400" rx="393" ry="108" opacity=".53" />
          <ellipse cx="400" cy="400" rx="382" ry="100" strokeDasharray="2 7" opacity=".46" />
          <g className={styles.tracer}>
            <ellipse
              cx="400"
              cy="400"
              rx="393"
              ry="108"
              pathLength="100"
              strokeWidth="2"
              strokeDasharray="4 46"
              stroke="#a0fbff"
            />
          </g>
        </g>
        {relays.map(([x, y], index) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="10"
            className={styles.relay}
            style={{ animationDelay: `${-index * 0.7}s` }}
          />
        ))}
        <path d="M235 298 113 176H34m446 399 94 94h150" opacity=".72" />
        <path d="M34 176h22m646 493h22" strokeWidth="3" />
      </g>
      <g fill="currentColor" fontSize="12" className="font-hud-mono" letterSpacing="2">
        <text x="34" y="162">
          38°N 122°W
        </text>
        <text x="724" y="656" textAnchor="end">
          23°S 047°W
        </text>
      </g>
    </svg>
  );
}
