export type HttpContext = {
  correlationId: string;
  rawBody?: string;
  authUser?: {
    userId: string;
    email: string | null;
  } | null;
};

declare global {
  // Express request augmentation uses its exported namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      context: HttpContext;
    }
  }
}

export {};
