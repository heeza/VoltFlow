/** Domain failure the controller turns into `{ error: code }` with its HTTP status. */
export class NavBridgeError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
  ) {
    super(code);
    this.name = 'NavBridgeError';
  }
}
