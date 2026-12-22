import { describe, expect, it } from 'vitest';
import { actionFor, moveFor } from './keys';

const map = { field: false, control: false, scroller: false };

describe('the map’s keys', () => {
  it('turn, zoom, jump between the five scales, and start or skip the trip', () => {
    expect(actionFor('ArrowLeft', map)).toEqual({ do: 'move', move: 'left' });
    expect(actionFor('ArrowUp', map)).toEqual({ do: 'move', move: 'up' });
    expect(actionFor('+', map)).toEqual({ do: 'move', move: 'in' });
    expect(actionFor('-', map)).toEqual({ do: 'move', move: 'out' });
    expect(['1', '2', '3', '4', '5'].map((k) => actionFor(k, map))).toEqual(['earth', 'solar', 'stars', 'galaxy', 'universe'].map((level) => ({ do: 'level', level })));
    expect(actionFor('6', map)).toBeNull();
    expect(actionFor('a', map)).toBeNull();
    expect(actionFor(' ', map)).toEqual({ do: 'trip' });
  });

  it('zoom with or without Shift, so letting go of Shift first still lets go of the key', () => {
    expect(moveFor('=')).toBe(moveFor('+'));
    expect(moveFor('_')).toBe(moveFor('-'));
  });

  it('leave a field, a focused button and a scrolling list their own keys', () => {
    for (const k of ['1', ' ', '-', 'ArrowLeft']) expect(actionFor(k, { ...map, field: true }), k).toBeNull();
    expect(actionFor(' ', { ...map, control: true })).toBeNull();
    expect(actionFor('2', { ...map, control: true })).not.toBeNull();
    expect(actionFor('ArrowDown', { ...map, scroller: true })).toBeNull();
    expect(actionFor('+', { ...map, scroller: true })).not.toBeNull();
  });
});
