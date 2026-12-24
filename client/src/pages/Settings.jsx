import Alerts from '../Alerts.jsx';

export default function Settings({ theme, onTheme }) {
  return (
    <>
      <section>
        <h2>Appearance</h2>
        <div className="row">
          {[['dark', 'Dark'], ['light', 'White']].map(([value, label]) => (
            <button key={value} aria-pressed={theme === value} onClick={() => onTheme(value)}>{label}</button>
          ))}
        </div>
      </section>
      <section>
        <h2>Notifications</h2>
        <Alerts />
      </section>
    </>
  );
}
