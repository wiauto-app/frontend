export interface MetaFbqFunction {
  (
    action: string,
    event: string,
    params?: Record<string, unknown>,
    options?: { eventID: string },
  ): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: ArrayLike<unknown>[];
  loaded?: boolean;
  version?: string;
  push?: MetaFbqFunction;
}

/** `oaiq` de ChatGPT Ads: init, consent y measure. */
export type OpenAiPixelFunction = (...args: unknown[]) => void;

export interface ClarityFunction {
  (...args: unknown[]): void;
  q?: unknown[];
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: MetaFbqFunction;
    _fbq?: MetaFbqFunction;
    clarity?: ClarityFunction;
    oaiq?: OpenAiPixelFunction;
  }
}

export {};
