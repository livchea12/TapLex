/** Runs tasks one at a time, so overlapping changes can't overwrite each other. */
export class SerialQueue {
  private last: Promise<unknown> = Promise.resolve();

  public run<T>(task: () => Promise<T>): Promise<T> {
    // Passed twice so that one failed task doesn't block the next.
    const result = this.last.then(task, task);
    this.last = result;
    return result;
  }
}
