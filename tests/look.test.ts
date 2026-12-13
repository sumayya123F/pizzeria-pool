import { describe, expect, it } from 'vitest';
import {
  CAR_STOPS, FLICK, VAN_STOPS, WALK_SPEED, between, graceFor, nearestStop, newLook, nextStop, radPerPx, shouldEaseBack, snapStop, stepLook,
  towards, towardsDir, wrapAngle,
} from '../src/components/drive/look';

const id = (stops: typeof CAR_STOPS, i: number) => stops[i].id;

describe('angle wrap', () => {
  it('folds any angle into (-π, π]', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(3 * Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
    expect(wrapAngle(-5 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(7)).toBeCloseTo(7 - 2 * Math.PI);
  });
});

describe('look stops', () => {
  it('finds the nearest stop, across the back too', () => {
    expect(id(CAR_STOPS, nearestStop(CAR_STOPS, 0.3))).toBe('front');
    expect(id(CAR_STOPS, nearestStop(CAR_STOPS, 1.0))).toBe('left');
    expect(id(CAR_STOPS, nearestStop(CAR_STOPS, -3.0))).toBe('back');
    expect(id(CAR_STOPS, nearestStop(CAR_STOPS, 3.0))).toBe('back');
    expect(id(VAN_STOPS, nearestStop(VAN_STOPS, -1.7))).toBe('hatch');
  });

  it('steps round the car: front, left, back, right, front', () => {
    const seen: string[] = [];
    let y = 0;
    for (let k = 0; k < 4; k++) {
      const i = nextStop(CAR_STOPS, y, 1);
      y = towardsDir(y, CAR_STOPS[i].yaw, 1);
      seen.push(CAR_STOPS[i].id);
    }
    expect(seen).toEqual(['left', 'back', 'right', 'front']);
    // a full turn, always to the left
    expect(y).toBeCloseTo(2 * Math.PI);
  });

  it('one step right from ahead in the van is the serving hatch', () => {
    expect(id(VAN_STOPS, nextStop(VAN_STOPS, 0, -1))).toBe('hatch');
    expect(id(VAN_STOPS, nextStop(VAN_STOPS, VAN_STOPS[3].yaw, -1))).toBe('back');
  });

  it('snaps to the nearest stop when let go slowly, the next one on a flick', () => {
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, 0.4, 0))).toBe('front');
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, 0.8, 0))).toBe('left');
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, 0.3, FLICK + 1))).toBe('left');
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, 0.3, -(FLICK + 1)))).toBe('front');
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, 0.1, -(FLICK + 1)))).toBe('right');
    // a flick from right at a stop goes on past it
    expect(id(CAR_STOPS, snapStop(CAR_STOPS, CAR_STOPS[1].yaw, FLICK + 1))).toBe('back');
  });

  it('turns the short way round', () => {
    expect(towards(3.0, -3.0)).toBeCloseTo(3.0 + (2 * Math.PI - 6));
    expect(towards(0.2, 0)).toBeCloseTo(0);
  });

  it('says where the head is between two stops', () => {
    const b = between(CAR_STOPS, 0.61);
    expect(id(CAR_STOPS, b.a)).toBe('front');
    expect(id(CAR_STOPS, b.b)).toBe('left');
    expect(b.t).toBeCloseTo(0.5, 1);
    const at = between(VAN_STOPS, VAN_STOPS[3].yaw);
    expect(id(VAN_STOPS, at.a)).toBe('hatch');
    expect(at.t).toBe(0);
  });

  it('a full-width swipe turns about 160 degrees', () => {
    expect(radPerPx(390) * 390).toBeCloseTo(2.8);
    expect(radPerPx(200) * 320).toBeCloseTo(2.8);
  });
});

describe('back to the road', () => {
  it('waits a moment, less at speed, longer reversing while looking back', () => {
    expect(graceFor(2, 1.2)).toBeGreaterThan(graceFor(15, 1.2));
    expect(graceFor(-3, Math.PI)).toBeGreaterThan(graceFor(3, Math.PI));
    expect(graceFor(30, 1.2)).toBeGreaterThanOrEqual(0.7);
  });

  it('only turns back when driving off while looking away and not holding a swipe', () => {
    expect(shouldEaseBack({ yaw: 1.2, speed: 5, away: 3, holding: false })).toBe(true);
    expect(shouldEaseBack({ yaw: 1.2, speed: 5, away: 3, holding: true })).toBe(false);
    expect(shouldEaseBack({ yaw: 0, speed: 5, away: 3, holding: false })).toBe(false);
    expect(shouldEaseBack({ yaw: 1.2, speed: WALK_SPEED * 0.5, away: 30, holding: false })).toBe(false);
    expect(shouldEaseBack({ yaw: 1.2, speed: 5, away: 0.2, holding: false })).toBe(false);
  });

  it('stepping: parked looking at the hatch stays; driving off turns back to the front', () => {
    let L = { ...newLook(), target: -2, yaw: -2 };
    for (let i = 0; i < 300; i++) L = stepLook(L, 1 / 60, { speed: 0, reduced: false, stops: VAN_STOPS }).look;
    expect(L.target).toBeCloseTo(-2);
    let eased = false;
    for (let i = 0; i < 300; i++) { const r = stepLook(L, 1 / 60, { speed: 6, reduced: false, stops: VAN_STOPS }); L = r.look; eased ||= r.eased; }
    expect(eased).toBe(true);
    expect(wrapAngle(L.yaw)).toBeCloseTo(0, 2);
  });

  it('turns smoothly, or at once with reduced motion', () => {
    const L = { ...newLook(), target: 1.2 };
    expect(stepLook(L, 1 / 60, { speed: 0, reduced: false, stops: CAR_STOPS }).look.yaw).toBeLessThan(1.2);
    expect(stepLook(L, 1 / 60, { speed: 0, reduced: true, stops: CAR_STOPS }).look.yaw).toBe(1.2);
  });
});
