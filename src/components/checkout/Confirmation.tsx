import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY } from '../../data/ingredients';
import { drinkLines, portionsOf, sideLines } from '../../lib/pricing';
import { fmtTime } from '../../lib/storage';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { GiftBag } from '../GiftBag';
import { createPortal } from 'react-dom';
import { DeliveryDrive, fmtTime as fmtClock } from '../drive/DeliveryDrive';
import { InTown } from '../drive/TownTogether';
import { HOUSE_BY } from '../../game/drive';
import { myCar } from '../../state/garage';

export function Confirmation() {
  const { s, store } = usePizzaBuilder();
  const o = s.order;
  if (!o) return null;
  const pickup = o.payload.fulfillment === 'pickup';
  const labels = pickup ? ['Received', 'In the Oven', 'Ready for Pickup', 'Picked Up'] : ['Received', 'In the Oven', 'Out for Delivery', 'Delivered'];
  const op = o.payload.pizza;
  const t = o.payload.totals;
  const lines = [
    { k: `${SIZE_BY[op.size].label} · ${CRUST_BY[op.crust].label}`, v: '' },
    { k: `${SAUCE_BY[op.sauce].label} · ${CHEESE_BY[op.cheese].label} cheese`, v: '' },
    ...portionsOf(op.pieces).map((p) => ({ k: `${ING_BY[p.id].name} ×${p.count}`, v: fmt(p.count * ING_BY[p.id].price) })),
    ...drinkLines(op.drinks).map((l) => ({ k: `${l.drink.name} ×${l.count}`, v: fmt(l.price) })),
    ...sideLines(op.sides).map((l) => ({ k: `${l.side.name} ×${l.count}`, v: fmt(l.price) })),
    { k: 'Subtotal', v: fmt(t.subtotal) },
    { k: pickup ? 'Pickup' : 'Delivery', v: t.delivery ? fmt(t.delivery) : 'Free' },
    { k: 'Total', v: fmt(t.total) },
  ];

  return (
    <>
      <div className="dlg-h">
        <span className="eyebrow" style={{ color: 'var(--basil-ink)' }}>Order confirmed</span>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => store.closeDialog()}><CloseIcon /></button>
      </div>
      <div className="done">
        <div className="scene" aria-hidden="true">
          <svg className="scene-oven" viewBox="0 0 150 120">
            <path d="M10 120V50a65 45 0 0 1 130 0v70z" fill="#8B5A2B" />
            <path d="M18 120V54a57 38 0 0 1 114 0v66z" fill="#A86B36" />
            <path d="M40 120V80a35 26 0 0 1 70 0v40z" fill="#2B1810" />
            <path d="M50 120c4-14 10-10 14-22 4 10 8 6 11 18 3-12 9-14 12-24 4 12 9 14 12 28z" fill="#FF8A2A" />
            <rect x="62" y="4" width="26" height="22" rx="3" fill="#6E4520" />
          </svg>
          <svg className="slide-pz" viewBox="-50 -50 100 100">
            <circle r="46" fill="#D9A066" /><circle r="38" fill="#C8321F" /><circle r="32" fill="#FFE29A" />
            <circle cx="-12" cy="-8" r="7" fill="#B3302A" /><circle cx="12" cy="6" r="7" fill="#B3302A" />
            <circle cx="-4" cy="18" r="6" fill="#B3302A" /><circle cx="14" cy="-16" r="5" fill="#2F8F46" />
          </svg>
          <svg className="scooter" viewBox="0 0 110 70">
            <circle cx="20" cy="56" r="11" fill="#2B2118" /><circle cx="20" cy="56" r="4" fill="#ccc" />
            <circle cx="88" cy="56" r="11" fill="#2B2118" /><circle cx="88" cy="56" r="4" fill="#ccc" />
            <path d="M14 48h44l10-18h12l8 24H72L62 48" fill="#E63B2E" />
            <rect x="12" y="22" width="30" height="24" rx="4" fill="#FFC94A" />
            <path d="M20 30h14M20 37h10" stroke="#8B5A2B" strokeWidth="3" strokeLinecap="round" />
            <path d="M80 30l6-16h8" stroke="#2B2118" strokeWidth="4" strokeLinecap="round" fill="none" />
            <circle cx="60" cy="14" r="8" fill="#E63B2E" /><path d="M56 22l-4 18h14l-2-18z" fill="#2B2118" />
          </svg>
        </div>
        <div className="done-h">
          <h2 id="dlg-title" tabIndex={-1}>Order placed! 🎉</h2>
          <span className="oid">Order {o.id}</span>
          <p className="eta">{(pickup ? 'Ready for pickup around ' : 'Arriving around ') + fmtTime(o.at)}</p>
        </div>
        <div>
          <div className="bar" role="progressbar" aria-label="Order progress" aria-valuemin={0} aria-valuemax={3} aria-valuenow={o.step} aria-valuetext={labels[o.step]}>
            <span style={{ width: `${Math.round((o.step / 3) * 100)}%` }} />
          </div>
          <ol className="track" style={{ marginTop: 14 }}>
            {labels.map((l, i) => (
              <li key={l} className={i < o.step ? 'is-done' : i === o.step ? 'is-now' : ''}>
                <span className="dot">
                  {i < o.step && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
                  )}
                </span>
                <span>{l}<span className="vh">{i < o.step ? ' (done)' : i === o.step ? ' (current)' : ''}</span></span>
              </li>
            ))}
          </ol>
        </div>
        {o.house && o.step >= 2 && (
          <div className={'od-drive' + (o.drive ? ' done' : '')}>
            {!o.drive ? (
              <>
                <svg className="od-car" viewBox="0 0 120 64" aria-hidden="true">
                  <path d="M10 44c0-7 4-11 11-12l14-3 12-13c3-3 6-4 10-4h26c4 0 7 1 10 4l12 14 10 3c5 1 7 5 7 10v9H10z" fill="#C42F20" />
                  <path d="M52 20h18v13H42zM74 20h14c2 0 3 1 5 2l9 11H74z" fill="#BFE3F2" />
                  <rect x="46" y="4" width="22" height="10" rx="2" fill="#FFC94A" /><text x="57" y="11.5" textAnchor="middle" fontSize="6" fontWeight="800" fill="#7A1A10">PIZZA</text>
                  <circle cx="32" cy="54" r="9" fill="#2B2118" /><circle cx="32" cy="54" r="3.5" fill="#C9CED3" /><circle cx="94" cy="54" r="9" fill="#2B2118" /><circle cx="94" cy="54" r="3.5" fill="#C9CED3" />
                </svg>
                <div>
                  <h3>Your pizza is in the car!</h3>
                  <p>Drive it to {o.payload.customer.name.split(' ')[0] || 'the'}’s house yourself: <strong>{HOUSE_BY[o.house]?.label}</strong>, Slice Street.</p>
                  <div className="od-b">
                    <button type="button" className="btn btn-primary btn-lg" onClick={store.startOrderDrive}>🚗 Drive the pizza</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => store.finishOrderDrive({ seconds: 0, bumps: 0, stars: 0, skipped: true })}>Let our driver take it</button>
                  </div>
                </div>
              </>
            ) : (
              <p className="od-res" role="status">
                {o.drive.skipped ? <>🛵 Our driver took it. Delivered!</> : <>🏁 You delivered it in <strong>{fmtClock(o.drive.seconds)}</strong>{o.drive.bumps ? `, ${o.drive.bumps} ${o.drive.bumps === 1 ? 'bump' : 'bumps'}` : ', no bumps'} · <span aria-label={`${o.drive.stars} of 3 stars`}>{'★'.repeat(o.drive.stars)}{'☆'.repeat(3 - o.drive.stars)}</span></>}
              </p>
            )}
          </div>
        )}
        {s.orderDrive && o.house && createPortal(
          // keys inside the drive stay in the drive (portals pass React events up to the order dialog)
          <div onKeyDown={(e) => e.stopPropagation()}>
            {(() => {
              const c = myCar(s.owned), house = o.house ?? '';
              const car = { ...c, roofSign: c.work !== 'none' };
              return (
                <InTown key={o.id} car={car} sfx={store.sfx.bind(store)}>
                  {(together) => <DeliveryDrive customerName={o.payload.customer.name.split(' ')[0] || 'your customer'} houseId={house}
                    car={car} reducedMotion={store.reduced()} sfx={store.sfx.bind(store)} onDone={store.finishOrderDrive} together={together} />}
                </InTown>
              );
            })()}
          </div>,
          document.body,
        )}
        {o.payload.welcomeGift && (
          <div className="first-gift">
            <GiftBag size={70} />
            <p><strong>Welcome to Pizzeria Pool!</strong>As a thank-you for your first order, a mini gift bag with a mini brownie or a slice of Swiss roll is coming with your pizza.</p>
          </div>
        )}
        <details className="recap">
          <summary>Order recap · {fmt(t.total)}</summary>
          <ul>
            <li><strong>{op.name}</strong><span>×{op.quantity}</span></li>
            {lines.map((l) => <li key={l.k}><span>{l.k}</span><span>{l.v}</span></li>)}
          </ul>
        </details>
        <div className="done-b">
          <button type="button" className="btn btn-primary btn-lg" onClick={store.resetAll}>Build Another Pizza</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={store.sharePizza}>Share My Pizza</button>
        </div>
      </div>
    </>
  );
}
