import { useState } from 'react';
import type { ComponentProps } from 'react';

import { rupeesToPaise } from '@/lib/money';
import { Field } from '@/ui/components';

import { paiseToRupees } from './plans';

/** Rupee input that reports paise (null when empty or not a number). Keeps its own text while typing. */
export function MoneyField({ label, paise, onChange, ...rest }: { label: string; paise: number | null; onChange: (p: number | null) => void } & Omit<ComponentProps<typeof Field>, 'label' | 'value' | 'onChangeText' | 'onChange'>) {
  const [text, setText] = useState(paiseToRupees(paise));
  return (
    <Field
      label={label}
      value={text}
      keyboardType="decimal-pad"
      onChangeText={(v) => {
        setText(v);
        onChange(v.trim() ? rupeesToPaise(v) : null);
      }}
      {...rest}
    />
  );
}

/** Plain number input (feet, weeks, percent). */
export function NumField({ label, value, onChange, style }: { label: string; value: number; onChange: (n: number) => void; style?: ComponentProps<typeof Field>['style'] }) {
  const [text, setText] = useState(value ? String(value) : '');
  return (
    <Field
      label={label}
      value={text}
      keyboardType="decimal-pad"
      style={style}
      onChangeText={(v) => {
        setText(v);
        const n = parseFloat(v.replace(',', '.'));
        onChange(Number.isFinite(n) ? n : 0);
      }}
    />
  );
}
