import type { TestCase } from './types';

/** "test_empty_project_returns_400" reads as "Empty project returns 400". */
export function readable(name: string): string {
  const words = name.replace(/^test_?/, '').replace(/_+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : name;
}

/** "library.tests.test_loans.CheckoutTests" reads as "Checkout". */
export function suite(group: string): string {
  const name = (group.split('.').pop() ?? group).replace(/(Test)?Cases?$|Tests?$/, '');
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2') || group;
}

/**
 * The two sides of a failed assertEqual. These projects write assertEqual(actual, expected), so the
 * sides are only named when the source line shows a plain literal in the expected place.
 */
export function comparison(test: TestCase): { got: string; expected: string } | null {
  const values = test.output.match(/^AssertionError: (?:\w+ differ: )?(.+?) != (.+?)(?: : .*)?$/m);
  const call = test.output.match(/assertEqual\((.+)/);
  if (!values || !call) return null;
  const literalSecond = /,\s*(-?\d|["'{[(]|True\b|False\b|None\b|Decimal\()/.test(call[1]);
  const literalFirst = /^\s*(-?\d|["'{[(]|True\b|False\b|None\b)/.test(call[1]);
  return literalSecond && !literalFirst ? { got: values[1], expected: values[2] } : null;
}
