'use client';

export default function Switch({ title, hint, checked, onChange }) {
  return (
    <label className="toggle">
      <span><b>{title}</b><span className="muted small">{hint}</span></span>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <i />
      </span>
    </label>
  );
}
