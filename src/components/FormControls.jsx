// Small form controls shared by the studio (pages/Admin.jsx) and its layer tools (components/LayerTools.jsx).
export function Field({ label, children, hint }) {
  return (
    <label className="mk-field field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
export function Num({ label, value, onChange, min, max, step = 1 }) {
  return (
    <Field label={label}>
      <input
        className="mk-input"
        type="number"
        value={value ?? 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
      />
    </Field>
  );
}
export function Select({ label, value, onChange, options }) {
  return (
    <Field label={label}>
      <select className="mk-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function Toggle({ label, checked, onChange }) {
  return (
    <label className="mk-toggle toggle">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="mk-toggle__track">
        <span className="mk-toggle__thumb" />
      </span>
      <span>{label}</span>
    </label>
  );
}
export function Range({ label, value, onChange, min, max, step, format = (v) => v }) {
  return (
    <Field label={`${label} · ${format(value)}`}>
      <input className="mk-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </Field>
  );
}
