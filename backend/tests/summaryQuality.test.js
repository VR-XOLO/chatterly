import { describe, expect, it } from 'vitest';
import { CASES } from '../scripts/summaryQuality/cases.js';
import { score } from '../scripts/summaryQuality/score.js';
import { splitMessages } from '../src/modules/conversation/services/summary.prompt.js';

describe('the summary quality set', () => {
  it('only expects sources that exist, and has one chat that needs several parts', () => {
    for (const { name, messages, expect: expected } of CASES) {
      for (const { from } of expected) {
        expect(
          from.every((index) => messages[index]),
          name,
        ).toBe(true);
      }
    }
    expect(CASES.filter(({ messages }) => splitMessages(messages).length > 1)).toHaveLength(1);
  });

  it('notices what is missing, badly sourced or forbidden', () => {
    const one = {
      expect: [
        { what: 'time', match: [/12:10/], from: [3] },
        { what: 'stove', match: [/stove/], from: [1] },
      ],
      never: [/cancelled/],
    };
    const good = [
      { text: 'At 12:10', sources: [0, 3] },
      { text: 'Bring the stove', sources: [1] },
    ];
    expect(score(one, good)).toEqual({ passed: 3, total: 3, problems: [] });
    const bad = [{ text: 'At 12:10, or cancelled', sources: [0] }];
    expect(score(one, bad).problems).toEqual([
      'wrong source: time',
      'missing: stove',
      'should not say: At 12:10, or cancelled',
    ]);
  });
});
