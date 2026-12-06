/// <reference lib="webworker" />

import { convert, MathJaxFontLoadError } from "./mathjax-engine";
import { mathJaxErrorMessage } from "./mathjax-protocol";
import type {
  MathJaxWorkerRequest,
  MathJaxWorkerResponse,
} from "./mathjax-protocol";

const worker = self as unknown as DedicatedWorkerGlobalScope;

worker.addEventListener(
  "message",
  async ({ data }: MessageEvent<MathJaxWorkerRequest>) => {
    try {
      const result = await convert(...data.args);
      worker.postMessage({
        type: "result",
        id: data.id,
        result,
      } satisfies MathJaxWorkerResponse);
    } catch (error) {
      worker.postMessage({
        type: "error",
        id: data.id,
        message: mathJaxErrorMessage(error),
        ...(error instanceof MathJaxFontLoadError && { restartWorker: true }),
      } satisfies MathJaxWorkerResponse);
    }
  },
);
worker.postMessage({ type: "ready" } satisfies MathJaxWorkerResponse);
