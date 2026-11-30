"use strict";

class BinarySemaphore {
  constructor(initialValue = 0) {
    if (initialValue !== 0 && initialValue !== 1) {
      throw new RangeError("Бінарний семафор може мати лише значення 0 або 1.");
    }
    this.value = initialValue;
    this.waiters = [];
    this.failure = null;
  }

  acquire(timeoutMs = 0) {
    if (this.failure) return Promise.reject(this.failure);
    if (this.value === 1) {
      this.value = 0;
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: null };
      if (timeoutMs > 0) {
        waiter.timer = setTimeout(() => {
          const index = this.waiters.indexOf(waiter);
          if (index !== -1) this.waiters.splice(index, 1);
          reject(new Error("Час очікування семафора вичерпано."));
        }, timeoutMs);
      }
      this.waiters.push(waiter);
    });
  }

  release() {
    if (this.failure) throw this.failure;
    const waiter = this.waiters.shift();
    if (waiter) {
      if (waiter.timer) clearTimeout(waiter.timer);
      waiter.resolve();
    } else {
      this.value = 1;
    }
  }

  fail(error) {
    if (this.failure) return;
    this.failure = error instanceof Error ? error : new Error(String(error));
    for (const waiter of this.waiters.splice(0)) {
      if (waiter.timer) clearTimeout(waiter.timer);
      waiter.reject(this.failure);
    }
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { BinarySemaphore };
}
