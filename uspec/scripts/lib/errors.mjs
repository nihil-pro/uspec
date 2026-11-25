export class UspecError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'UspecError';
    this.extra = extra;
  }
}

export class StateError extends UspecError {
  constructor(message, extra = {}) {
    super(message, extra);
    this.name = 'StateError';
  }
}
