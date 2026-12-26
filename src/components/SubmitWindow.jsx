import { useEffect, useRef, useState } from 'react';
import Window from './Window.jsx';
import { MAX_NAME, MAX_NOTE, checkSuggestion, cleanSuggestion, hasErrors, sendSuggestion } from '../lib/suggest.js';

const EMPTY = { name: '', link: '', note: '' };

// "Suggest a site" (Figma "Submit window" and "Submit window · states"): site name
// and link (marked Required), and a note (marked Optional, with a 0/1000 counter). Send checks the fields (a link must be a full link,
// "Please add a full link, like https://linear.app"), then shows Sending… and
// Thanks! The sending itself is lib/suggest.js's sendSuggestion, which is not wired
// to email yet.
export default function SubmitWindow({ open, onClose }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({ name: '', link: '' });
  const [checked, setChecked] = useState(false); // after the first Send, fields re-check as they change
  const [state, setState] = useState('form'); // 'form' | 'sending' | 'thanks'
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const nameRef = useRef(null);
  const linkRef = useRef(null);

  // A fresh form each time it opens after a thank-you; a half-filled one is kept.
  useEffect(() => {
    if (open) return;
    run.current += 1; // a send still running is forgotten
    if (state === 'thanks') {
      setValues(EMPTY);
      setErrors({ name: '', link: '' });
      setChecked(false);
    }
    setState('form');
    setFailed(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (e) => {
    const next = { ...values, [key]: e.target.value };
    setValues(next);
    if (checked && key !== 'note') setErrors(checkSuggestion(next));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (state === 'sending') return;
    const errs = checkSuggestion(values);
    setErrors(errs);
    setChecked(true);
    setFailed(false);
    if (hasErrors(errs)) {
      (errs.name ? nameRef : linkRef).current?.focus();
      return;
    }
    const id = (run.current += 1);
    setState('sending');
    try {
      await sendSuggestion(cleanSuggestion(values));
      if (run.current === id) setState('thanks');
    } catch {
      if (run.current === id) {
        setState('form');
        setFailed(true);
      }
    }
  };

  if (state === 'thanks') {
    return (
      <Window open={open} onClose={onClose} label="Thanks!" className="win--submit">
        <h2 className="win__title" role="status">Thanks!</h2>
        <p className="win__text">Your suggestion is in. If it fits Trove, it will show up after a quick check.</p>
        <div className="win__actions">
          <button type="button" className="v2-btn v2-btn--dark" onClick={onClose} data-autofocus>
            Done
          </button>
        </div>
      </Window>
    );
  }

  const sending = state === 'sending';
  return (
    <Window open={open} onClose={onClose} label="Suggest a site" className="win--submit">
      <h2 className="win__title">Suggest a site</h2>
      <p className="win__text">Know a site that belongs in Trove? Send it and it gets checked by hand.</p>
      <form className="win__form" onSubmit={submit} noValidate aria-busy={sending}>
        <div className={`win-field${errors.name ? ' has-error' : ''}`}>
          <div className="win-field__head">
            <label htmlFor="suggest-name">Site name</label>
            <span className="win-field__mark" aria-hidden="true">
              Required
            </span>
          </div>
          <input
            ref={nameRef}
            id="suggest-name"
            name="name"
            type="text"
            autoComplete="off"
            maxLength={MAX_NAME}
            placeholder="Linear"
            value={values.name}
            onChange={set('name')}
            readOnly={sending}
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'suggest-name-error' : undefined}
            data-autofocus
          />
          {errors.name && (
            <p className="win-field__error" id="suggest-name-error">
              {errors.name}
            </p>
          )}
        </div>
        <div className={`win-field${errors.link ? ' has-error' : ''}`}>
          <div className="win-field__head">
            <label htmlFor="suggest-link">Link</label>
            <span className="win-field__mark" aria-hidden="true">
              Required
            </span>
          </div>
          <input
            ref={linkRef}
            id="suggest-link"
            name="link"
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="https://linear.app"
            value={values.link}
            onChange={set('link')}
            readOnly={sending}
            aria-required="true"
            aria-invalid={Boolean(errors.link)}
            aria-describedby={errors.link ? 'suggest-link-error' : undefined}
          />
          {errors.link && (
            <p className="win-field__error" id="suggest-link-error">
              {errors.link}
            </p>
          )}
        </div>
        <div className="win-field">
          <div className="win-field__head">
            <label htmlFor="suggest-note">Why it’s good</label>
            <span className="win-field__mark" aria-hidden="true">
              Optional
            </span>
          </div>
          <div className="win-field__box">
            <textarea id="suggest-note" name="note" maxLength={MAX_NOTE} placeholder="A short note" value={values.note} onChange={set('note')} readOnly={sending} />
            <span className="win-field__count" aria-hidden="true">
              {values.note.length}/{MAX_NOTE}
            </span>
          </div>
        </div>
        <div className="win__actions win__actions--form">
          <button type="submit" className={`v2-btn v2-btn--dark${sending ? ' is-busy' : ''}`} aria-disabled={sending}>
            {sending ? 'Sending…' : 'Send suggestion'}
          </button>
          <button type="button" className={`v2-btn v2-btn--ghost${sending ? ' is-muted' : ''}`} onClick={onClose}>
            Cancel
          </button>
        </div>
        {failed && (
          <p className="win-field__error win__failed" role="alert">
            Couldn’t send it. Please try again.
          </p>
        )}
      </form>
      <p className="win__note">New sites show up after a quick check.</p>
    </Window>
  );
}
