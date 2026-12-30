export function Dial({ label, text, value, min, max, onChange }: {
  label: string; text: string; value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  return (
    <div className="dial">
      <label>
        <span className="dial-label">{label}</span>
        <span className="dial-text">{text}</span>
        <input
          type="range" min={min} max={max} value={value} aria-valuetext={text}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
      <button type="button" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
