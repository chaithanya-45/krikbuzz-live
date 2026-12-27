// Replays the latest ball: run-up, arm swinging over, release, then the shot.
// The changing key restarts the CSS animation for every new ball.
export default function Delivery({ ball }) {
  const kind = ball.label === 'W' ? 'bowled' : ball.label === '6' ? 'six' : ball.label === '4' ? 'four' : ball.runsOffBat > 0 ? 'run' : 'dot';
  return (
    <svg key={ball.seq} className={`delivery ${kind}`} viewBox="0 0 320 110" aria-hidden="true">
      <path className="ground" d="M0 104H320" />
      <g className="bowler">
        <circle cx="34" cy="36" r="8" />
        <path d="M30 46L26 72L14 102M26 72L42 102M30 50L48 62" />
        <path className="arm" d="M30 48V22" />
      </g>
      <circle cx="270" cy="46" r="8" />
      <path d="M270 55V76L262 102M270 76L280 102M270 60L266 68" />
      <path className="bat" d="M266 68L256 98" />
      <path className="stumps" d="M292 102V74M298 102V74M304 102V74" />
      <g className="flight"><circle className="leather" cx="80" cy="22" r="5" /></g>
    </svg>
  );
}
