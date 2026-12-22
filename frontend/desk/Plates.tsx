import { useId } from "react";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Contours() {
  return (
    <>
      <g strokeWidth=".8" opacity=".52" strokeDasharray="2 3">
        <path d="M23 67L152 23M102 11v68M39 30h113" />
      </g>
      {range(10).map((i) => (
        <path
          key={i}
          transform={"translate(99 41) scale(" + (1 - i * 0.087) + ") translate(-99 -41)"}
          d="M37 66C12 46 50 39 65 26C76 16 83 5 104 10S118 22 137 26C160 32 153 57 133 58S113 56 94 69S50 78 37 66Z"
          strokeWidth={i % 3 === 0 ? 1.25 : 0.75}
          opacity={0.55 + i * 0.046}
          fill={i === 5 ? "currentColor" : "none"}
          fillOpacity=".08"
        />
      ))}
      <path d="M26 62Q65 56 80 43T115 29L149 14" strokeWidth="1.6" strokeDasharray="4 3" />
      {[
        [26, 62],
        [79, 44],
        [149, 14],
      ].map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i === 1 ? 4 : 3}
          fill={i === 1 ? "currentColor" : "var(--sheet)"}
          strokeWidth="1.5"
        />
      ))}
      <path d="M141 13l8 1-3 7" />
    </>
  );
}
function Plates() {
  return (
    <>
      <path strokeDasharray="3 3" d="M31 14v46m59-59v81m56-68v46M88 15v65" opacity=".6" />
      {[56, 39, 22].map((y, i) => (
        <g key={y} transform={"translate(0 " + y + ")"}>
          <path d="M31 0 89 -19 146 0 88 20Z" fill="var(--sheet)" strokeWidth="1.35" />
          <path
            d="M31 0 89 -19 146 0 88 20Z"
            fill="currentColor"
            fillOpacity={i === 2 ? 0.1 : 0.035}
          />
          <path d="M31 0v4l57 20 58-20v-4L88 20Z" fill="currentColor" fillOpacity=".22" />
          {i === 2 ? (
            <>
              {range(6).map((n) => (
                <path
                  key={n}
                  d={"M" + (40 + n * 8) + " " + (-3 - n * 2.62) + "l57 19.4"}
                  strokeWidth=".6"
                  opacity=".65"
                />
              ))}
              <ellipse cx="88" cy="0" rx="22" ry="8" fill="var(--sheet)" strokeWidth="1.25" />
              <ellipse cx="88" cy="0" rx="12" ry="4.3" fill="currentColor" fillOpacity=".1" />
              <path d="M55 0h66M88 -13v25" strokeDasharray="2 2" />
            </>
          ) : null}
        </g>
      ))}
    </>
  );
}
function Network() {
  const boxes = [
    [33, 28],
    [33, 58],
    [88, 43],
    [139, 18],
    [139, 68],
  ];
  return (
    <>
      <g opacity=".55" strokeDasharray="2 3">
        <path d="M10 43h151M33 7v68M139 3v79M88 10v67M53 17h104M53 69h103" />
      </g>
      <g strokeWidth="1.35">
        <path d="M33 27h20c13 0 11 16 24 16h10M33 57h20c13 0 11-14 24-14M88 43h11c14 0 9-25 25-25h15M88 43h11c14 0 9 25 25 25h15" />
        <path
          d="M139 18h8q13 0 13 13v24q0 13-13 13h-8M33 28H19q-8 0-8 8v14q0 8 8 8h14"
          opacity=".65"
          strokeDasharray="3 3"
        />
      </g>
      {boxes.map(([x, y], i) => (
        <g key={i} transform={"translate(" + x + " " + y + ")"}>
          {i === 2 ? (
            <>
              <path d="m0-16 16 16-16 16-16-16Z" fill="var(--sheet)" strokeWidth="1.4" />
              <path d="m0-11 11 11-11 11-11-11Z" fill="currentColor" fillOpacity=".17" />
            </>
          ) : i < 2 ? (
            <rect
              x="-8"
              y="-8"
              width="16"
              height="16"
              rx="3"
              fill="var(--sheet)"
              strokeWidth="1.3"
            />
          ) : (
            <circle r="9" strokeWidth="1.5" fill="var(--sheet)" />
          )}
          <circle r={i === 2 ? 3 : 2.2} fill="currentColor" />
        </g>
      ))}
      <path d="M50 24l4 3-4 3M119 15l4 3-4 3M119 65l4 3-4 3" />
    </>
  );
}
export function Plate({ i }: { i: number }) {
  const id = useId();
  return (
    <svg
      className="plate"
      aria-hidden="true"
      width="176"
      height="84"
      viewBox="0 0 176 84"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <pattern width="9" height="9" x="3" y="5" patternUnits="userSpaceOnUse" id={id}>
          <circle r=".65" fill="currentColor" opacity=".32" stroke="none" cx="1" cy="1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="176" height="84" stroke="none" fill={"url(#" + id + ")"} />
      {i === 0 ? <Contours /> : i === 1 ? <Plates /> : <Network />}
    </svg>
  );
}
