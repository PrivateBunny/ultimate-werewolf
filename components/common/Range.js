'use client';

export default function Range({ label, value, min, max, step = 1, onChange, format = (v) => v }) {
  return (
    <label className="field">
      <div className="range-head"><span>{label}</span><span>{format(value)}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
