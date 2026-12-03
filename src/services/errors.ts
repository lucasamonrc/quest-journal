/** A failure the API should surface as an RFC 9457 problem response. */
export class AppError extends Error {
  constructor(
    readonly status: 404 | 409 | 412 | 422,
    readonly title: string,
    detail?: string,
  ) {
    super(detail ?? title);
  }
}

export const notFound = (what: string) => new AppError(404, "Not found", `${what} does not exist.`);
