import type { FormEvent } from 'react';
import { calculateTotals, DELIVERY_FEE } from '../../lib/pricing';
import { validate } from '../../lib/storage';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

type ErrKey = 'name' | 'phone' | 'address';

export function DeliveryForm() {
  const { s, store } = usePizzaBuilder();
  const f = s.form;
  const errs = validate(f);
  const err = (k: ErrKey) => (errs[k] && (s.touched[k] || s.submitted) ? errs[k]! : '');
  const total = calculateTotals(s.pizza, f.fulfillment).total;
  const when = f.fulfillment === 'pickup' ? 'pickup' : 'delivery';
  const onSubmit = (e: FormEvent) => { e.preventDefault(); store.placeOrder(); };

  const field = (k: ErrKey, label: string, type: string, autoComplete: string, extra?: { inputMode?: 'tel' }) => (
    <div className="field">
      <label htmlFor={`f-${k}`}>{label} *</label>
      <input
        id={`f-${k}`} className={'in' + (err(k) ? ' bad' : '')} type={type} autoComplete={autoComplete} {...extra}
        value={f[k]} onChange={(e) => store.setField(k, e.target.value)} onBlur={() => store.touch(k)}
        aria-invalid={!!err(k)} aria-describedby={`e-${k}`} aria-required="true"
      />
      <p id={`e-${k}`} className="err">{err(k)}</p>
    </div>
  );

  return (
    <form className="form" noValidate onSubmit={onSubmit}>
      <fieldset className="fset">
        <legend>How do you want it?</legend>
        <div className="seg">
          <label className={'seg-o' + (f.fulfillment === 'delivery' ? ' on' : '')}>
            <input type="radio" name="ful" value="delivery" checked={f.fulfillment === 'delivery'} onChange={() => store.setField('fulfillment', 'delivery')} />
            <span>Delivery<small>{calculateTotals(s.pizza, 'delivery').delivery ? '+' + fmt(DELIVERY_FEE) : 'Free over $30'}</small></span>
          </label>
          <label className={'seg-o' + (f.fulfillment === 'pickup' ? ' on' : '')}>
            <input type="radio" name="ful" value="pickup" checked={f.fulfillment === 'pickup'} onChange={() => store.setField('fulfillment', 'pickup')} />
            <span>Pickup<small>No delivery fee</small></span>
          </label>
        </div>
      </fieldset>

      <div className="f2">
        {field('name', 'Full name', 'text', 'name')}
        {field('phone', 'Phone', 'tel', 'tel', { inputMode: 'tel' })}
      </div>

      {f.fulfillment === 'delivery' && (
        <>
          {field('address', 'Delivery address', 'text', 'street-address')}
          <div className="field">
            <label htmlFor="f-notes">Apartment, buzzer or notes (optional)</label>
            <textarea id="f-notes" className="in" value={f.notes} onChange={(e) => store.setField('notes', e.target.value)} />
          </div>
        </>
      )}

      <div className="field">
        <label htmlFor="f-time">Preferred time</label>
        <select id="f-time" className="in" value={f.time} onChange={(e) => store.setField('time', e.target.value)}>
          <option value="asap">ASAP (about 30 minutes)</option>
          {s.slots.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      <fieldset className="fset">
        <legend>Payment</legend>
        <div className="seg">
          <label className={'seg-o' + (f.payment === 'cash' ? ' on' : '')}>
            <input type="radio" name="pay" value="cash" checked={f.payment === 'cash'} onChange={() => store.setField('payment', 'cash')} />
            <span>Cash on {when}</span>
          </label>
          <label className={'seg-o' + (f.payment === 'card-on-delivery' ? ' on' : '')}>
            <input type="radio" name="pay" value="card-on-delivery" checked={f.payment === 'card-on-delivery'} onChange={() => store.setField('payment', 'card-on-delivery')} />
            <span>Card on {when}</span>
          </label>
        </div>
      </fieldset>

      {s.submitError && (
        <div className="oops" role="alert">
          <span>{s.submitError}</span>
          <button type="submit" className="btn btn-ghost btn-sm">Try again</button>
        </div>
      )}

      <button type="submit" className="btn btn-primary btn-lg place" disabled={s.submitting} aria-busy={s.submitting}>
        {s.submitting && <span className="ring" aria-hidden="true" />}
        <span>{s.submitting ? 'Placing your order…' : `Place Order · ${fmt(total)}`}</span>
      </button>
      <p className="fine">No payment is taken online. You pay when your pizza arrives.</p>
    </form>
  );
}
