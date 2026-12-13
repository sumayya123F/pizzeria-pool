import { BUSINESSES, type Business } from '../businesses';
import './picker.css';

/** The title screen's shop picker: which business you run today. */
export function BusinessPicker({ value, onPick }: { value: Business; onPick: (b: Business) => void }) {
  return (
    <div className="biz-pick" role="radiogroup" aria-label="Which shop do you want to run?">
      {BUSINESSES.map((b) => {
        const on = b.id === value.id;
        const p = b.progress();
        return (
          <button key={b.id} type="button" role="radio" aria-checked={on} className={'biz-card' + (on ? ' on' : '')} onClick={() => onPick(b)}>
            <span className="biz-icon" aria-hidden="true">{b.icon}</span>
            <span className="biz-t">
              <strong>{b.name}</strong>
              <small>{b.tagline}</small>
              <em>{p.day > 1 ? `Day ${p.day}` : 'New!'}</em>
            </span>
          </button>
        );
      })}
    </div>
  );
}
