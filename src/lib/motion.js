const mq = matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => mq.matches;
export const onReducedChange = (fn) => mq.addEventListener?.('change', () => fn(mq.matches));
