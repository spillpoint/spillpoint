// The editors' fields (M3c, M4j): a labelled text box, select or checkbox,
// with an optional hint and the engine's message under it when it names the
// field. The message is tied to the field for screen readers.
//
// 11l3, item 2: a field left blank isn't an error until it's been left. Something just added, a trial round say, has
// blank fields the engine asks for, and saying so before anything is typed reads as a mistake already made. So a
// blank's message shows by its field once the field has lost focus; any other message shows straight away. Which
// fields have been left is kept for the whole workspace (`LeftFields`), so a form that closes and opens again, or a
// tab switched away from and back, still shows what it showed.

import { createContext, useContext, useState } from "react";
import type React from "react";

import { isBlankMessage } from "./blankNames.ts";

/** The fields left so far, by DOM id, and the way to mark one. Without a provider, each field keeps its own. */
export const LeftFields = createContext<{ has: (id: string) => boolean; leave: (id: string) => void } | null>(null);

/** A field's message as it shows: a blank's only once the field has been left. */
function useShown(id: string, error: string | null): { error: string | null; onBlur: () => void } {
  const shared = useContext(LeftFields);
  const [own, setOwn] = useState(false);
  const left = shared ? shared.has(id) : own;
  const onBlur = () => (shared ? shared.leave(id) : setOwn(true));
  return { error: error && isBlankMessage(error) && !left ? null : error, onBlur };
}

export interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  hint?: React.ReactNode | undefined;
  /** Visually hidden label, for fields in a table whose column says what they are. */
  hiddenLabel?: boolean | undefined;
  numeric?: boolean | undefined;
  /** "date" gives the browser's date picker, which reads and writes YYYY-MM-DD. */
  type?: "text" | "date" | undefined;
}

export function Field({ id, label, value, onChange, error: given, hint, hiddenLabel, numeric, type = "text" }: FieldProps) {
  const { error, onBlur } = useShown(id, given);
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id} className={hiddenLabel ? "visually-hidden" : "field__label"}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={numeric ? "num" : undefined}
        inputMode={numeric ? "decimal" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        spellCheck={false}
        autoComplete="off"
      />
      {hint && (
        <span id={`${id}-hint`} className="field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

/** What a select with nothing chosen yet shows (11l3, item 1), as a lot's and a SAFE's already did (11j2b1, 11j2b2). */
export const CHOOSE = "Choose one";

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  error: string | null;
  hint?: React.ReactNode | undefined;
  wide?: boolean | undefined;
}

export function SelectField({ id, label, value, options, onChange, error: given, hint, wide }: SelectFieldProps) {
  const { error, onBlur } = useShown(id, given);
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={wide ? "field field--wide" : "field"}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={error ? true : undefined} aria-describedby={described}>
        {/* 11l3, item 1: nothing chosen yet shows as "Choose one", never as the first option it isn't. */}
        {value === "" && !options.some((o) => o.value === "") && <option value="">{CHOOSE}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && (
        <span id={`${id}-hint`} className="field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

export function CheckField({ id, label, checked, onChange, error, hint }: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void; error: string | null; hint?: React.ReactNode | undefined }) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field field--wide">
      <label className="check">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={described} />
        {label}
      </label>
      {hint && (
        <span id={`${id}-hint`} className="field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}
