// Small helpers over lists of numbers and cars.

export const THOUSAND = 1000;
export const MILLION = 1000 * THOUSAND;

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const average = (a: number, b: number) => (a + b) / 2;

export function groupBy<Item, Key>(items: Iterable<Item>, keyOf: (item: Item) => Key) {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key)!.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** The item with the smallest value; the first of equal ones. */
export const minBy = <Item>(items: Item[], valueOf: (item: Item) => number) =>
  items.reduce((best, item) => (valueOf(item) < valueOf(best) ? item : best));

export const sortedNumbers = (values: number[]) => [...values].sort((a, b) => a - b);

/** The middle value; of an even number of values, the lower of the two in the middle. */
export const median = (values: number[]) => sortedNumbers(values)[Math.floor((values.length - 1) / 2)];

/** How many numbers at the start of a sorted list pass the test. */
function countWhile(sorted: number[], test: (value: number) => boolean) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor(average(low, high));
    if (test(sorted[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

export const countBelow = (sorted: number[], value: number) => countWhile(sorted, (other) => other < value);
export const countUpTo = (sorted: number[], value: number) => countWhile(sorted, (other) => other <= value);
