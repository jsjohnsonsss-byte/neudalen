export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function row(label: string, input: HTMLElement): HTMLElement {
  const r = el('div', 'admRow');
  r.appendChild(el('div', 'admLabel', label));
  const box = el('div', 'admField');
  box.appendChild(input);
  r.appendChild(box);
  return r;
}

export function numInput(
  value: number,
  min: number,
  max: number,
  step: number,
  onChange: (v: number) => void
): HTMLInputElement {
  const i = el('input', 'admInput');
  i.type = 'number';
  i.value = String(value);
  i.min = String(min);
  i.max = String(max);
  i.step = String(step);
  i.addEventListener('change', () => {
    const v = Number(i.value);
    onChange(Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
  });
  return i;
}

export function txtInput(value: string, onChange: (v: string) => void): HTMLInputElement {
  const i = el('input', 'admInput');
  i.type = 'text';
  i.value = value;
  i.addEventListener('input', () => onChange(i.value));
  return i;
}

export function selInput(
  value: string,
  options: string[],
  onChange: (v: string) => void
): HTMLSelectElement {
  const s = el('select', 'admInput');
  for (const o of options) {
    const opt = el('option', '', o);
    opt.value = o;
    if (o === value) opt.selected = true;
    s.appendChild(opt);
  }
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

export function rangeInput(
  value: number,
  min: number,
  max: number,
  step: number,
  onChange: (v: number) => void
): HTMLElement {
  const wrap = el('div', 'admRange');
  const i = el('input', '');
  i.type = 'range';
  i.min = String(min);
  i.max = String(max);
  i.step = String(step);
  i.value = String(value);
  const out = el('span', 'admRangeOut', String(value));
  i.addEventListener('input', () => {
    out.textContent = i.value;
    onChange(Number(i.value));
  });
  wrap.appendChild(i);
  wrap.appendChild(out);
  return wrap;
}

export function tagsInput(values: string[], onChange: (v: string[]) => void): HTMLInputElement {
  const i = el('input', 'admInput');
  i.type = 'text';
  i.value = values.join(', ');
  i.addEventListener('change', () => {
    onChange(
      i.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  });
  return i;
}

export function label(text: string): HTMLElement {
  return el('div', 'admSection', text);
}

export function note(text: string): HTMLElement {
  return el('div', 'admNote', text);
}
