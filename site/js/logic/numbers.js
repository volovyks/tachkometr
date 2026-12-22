// Small helpers over lists of numbers and cars.

export const THOUSAND = 1000;

export const sum = (values) => values.reduce((total, value) => total + value, 0);

export const average = (a, b) => (a + b) / 2;

export function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** The item with the smallest value; the first of equal ones. */
export const minBy = (items, valueOf) => items.reduce((best, item) => (valueOf(item) < valueOf(best) ? item : best));

export const sortedNumbers = (values) => [...values].sort((a, b) => a - b);

/** The middle value; of an even number of values, the lower of the two in the middle. */
export const median = (values) => sortedNumbers(values)[Math.floor((values.length - 1) / 2)];

/** How many numbers at the start of a sorted list pass the test. */
function countWhile(sorted, test) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor(average(low, high));
    if (test(sorted[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

export const countBelow = (sorted, value) => countWhile(sorted, (other) => other < value);
export const countUpTo = (sorted, value) => countWhile(sorted, (other) => other <= value);
