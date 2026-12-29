export default function Lake() {
  return (
    <svg
      className="lake"
      viewBox="0 0 380 155"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#2058aa" />
          <stop offset=".4" stopColor="#80c9ff" />
          <stop offset=".65" stopColor="#fce2bb" />
          <stop offset="1" stopColor="#347ed4" />
        </linearGradient>
        <linearGradient id="shade">
          <stop stopColor="#102b50" />
          <stop offset=".33" stopColor="#102b50" stopOpacity=".96" />
          <stop offset=".74" stopColor="#102b50" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="#fff1c3" />
          <stop offset="1" stopColor="#ffe8b6" stopOpacity="0" />
        </radialGradient>
        <path
          id="pine"
          d="M0 0l-3 10 2-1-4 8 3-1-5 9 4-1-6 10H9L3 24l4 1-5-9 3 1-4-8 2 1Z"
        />
      </defs>
      <rect width="380" height="155" fill="url(#sky)" />
      <circle cx="282" cy="65" r="58" fill="url(#halo)" />
      <circle cx="282" cy="65" r="18" fill="#fff4d6" />
      <path
        fill="#8dbce5"
        d="M110 98L211 60 227 66 251 53 290 83 329 49 380 62V101H110"
      />
      <path
        fill="#508ed1"
        d="M119 95L192 42 205 51 217 46 250 75 263 78 281 92 324 64 342 45 358 52 380 33V103H119"
      />
      <path
        fill="#d3edff"
        opacity=".75"
        d="M171 59L192 42 205 51 217 46 235 63 217 52 213 58 207 55 210 62 192 47ZM321 67L342 45 358 52 342 50 336 59 336 55Z"
      />
      <path
        fill="#265fa7"
        d="M120 42Q211 64 243 89L275 100H128ZM295 99L326 84 380 59V99"
      />
      <path
        fill="#134483"
        d="M380 72L352 82 336 94 302 101H380ZM150 71L212 87 226 99 263 102H150Z"
      />
      {Array.from({ length: 24 }, (_, i) => (
        <rect
          key={i}
          x={282 + Math.sin(i * 8) * i - 9}
          y={101 + i * 2.1}
          width={4 + ((i * 13) % 29)}
          height="1.25"
          rx="1"
          fill="#fff2cd"
          opacity={0.91 - i * 0.033}
        />
      ))}
      <g fill="#092e5c">
        <path d="M380 105Q339 130 272 155H380ZM122 94L258 155H122Z" />
        {Array.from({ length: 38 }, (_, i) => {
          const x = i < 20 ? 388 - i * 4 : 142 + (i - 20) * 6,
            y = i < 20 ? 106 + i * 2.45 : 100 + (i - 20) * 3.3,
            k =
              (i < 20 ? 2.3 - i * 0.104 : 1.15) *
              (0.4 + Math.abs(Math.sin(i * 7)) * 0.74);
          return (
            <use
              key={i}
              href="#pine"
              transform={
                "translate(" + x + " " + (y - k * 31) + ") scale(" + k + ")"
              }
            />
          );
        })}
      </g>
      <path
        stroke="#163c6c"
        strokeLinecap="round"
        fill="none"
        d="M236 30q4-1 6 3 1-4 6-5m-1 13q3 0 4 2 1-3 4-3m48-15q3-1 5 2 1-3 4-4"
      />
      <rect width="380" height="155" fill="url(#shade)" />
    </svg>
  );
}
