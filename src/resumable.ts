export const isPromise = (value: any): value is Promise<any> => typeof value?.then === 'function';

async function resume (iterator: Generator, pending: Promise<any>) {
  let step: IteratorResult<any>;
  do {
    let value: any;
    let error: { reason: any } | undefined;
    try {
      value = await pending;
    } catch (reason) {
      error = { reason };
    }
    step = error ? iterator.throw(error.reason) : iterator.next(value);
    while (!step.done && !isPromise(step.value)) step = iterator.next(step.value);
    pending = step.value;
  } while (!step.done);
  return step.value;
}

/**
 * Like an async function, with `yield` for `await`, but returns the value itself when nothing had to wait.
 * Libraries that call back for a value often need it right away.
 */
export function resumable<This, Args extends any[]> (run: (this: This, ...args: Args) => Generator<any, any, any>) {
  return function (this: This, ...args: Args): any {
    const iterator = run.apply(this, args);
    let step = iterator.next();
    while (!step.done) {
      if (isPromise(step.value)) return resume(iterator, step.value);
      step = iterator.next(step.value);
    }
    return step.value;
  };
}
