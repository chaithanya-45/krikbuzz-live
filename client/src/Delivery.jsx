// A short replay of the latest ball. The changing key restarts the animation.
export default function Delivery({ ball }) {
  const out = ball.label === 'W';
  const far = ball.label === '6' ? 'six' : ball.label === '4' ? 'four' : ball.runsOffBat > 0 ? 'run' : 'dot';
  return (
    <div key={ball.seq} className={`delivery ${out ? 'bowled' : far}`} aria-hidden="true">
      <span className="bowler">🏃</span>
      <span className="leather" />
      <span className="bat">🏏</span>
      <span className="stumps">|||</span>
    </div>
  );
}
