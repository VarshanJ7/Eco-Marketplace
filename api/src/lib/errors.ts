/** An error whose message is safe to show to the user. `fields` maps form fields to messages. */
export class AppError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, `${what} not found.`);
