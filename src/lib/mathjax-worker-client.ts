import type {
  MathJaxConversion,
  MathJaxWorkerRequest,
  MathJaxWorkerResponse,
  RenderedEquation,
} from "./mathjax-protocol";
import workerUrl from "./mathjax-worker-url";

const REQUEST_TIMEOUT_MS = 30_000;

interface ActiveRequest {
  message: MathJaxWorkerRequest;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: RenderedEquation | undefined) => void;
  reject: (error: Error) => void;
}

interface WorkerConnection {
  worker: Worker;
  ready: boolean;
  request?: ActiveRequest;
}

let connection: WorkerConnection | undefined;
let unavailable = false;
let nextId = 0;

function takeRequest(current: WorkerConnection) {
  const request = current.request;
  current.request = undefined;
  if (request) clearTimeout(request.timer);
  return request;
}

function stop(current: WorkerConnection, reason: Error) {
  if (connection !== current) return;
  connection = undefined;
  current.worker.terminate();
  const request = takeRequest(current);
  if (current.ready) request?.reject(reason);
  else {
    // The worker never received an equation. Older browsers and restrictive
    // hosts can still use the direct renderer without repeatedly starting it.
    unavailable = true;
    request?.resolve(undefined);
  }
}

function sendRequest(current: WorkerConnection) {
  const pending = current.request;
  if (!pending) return;
  try {
    current.worker.postMessage(pending.message);
  } catch {
    stop(current, new Error("The equation could not be sent to MathJax."));
  }
}

function openWorker(): WorkerConnection | undefined {
  let worker: Worker;
  try {
    worker = new Worker(workerUrl, {
      type: "module",
      name: "SciSlide MathJax",
    });
  } catch {
    unavailable = true;
    return;
  }
  const current: WorkerConnection = { worker, ready: false };
  worker.addEventListener(
    "message",
    ({ data }: MessageEvent<MathJaxWorkerResponse>) => {
      if (connection !== current) return;
      if (data.type === "ready") {
        if (current.ready) return;
        current.ready = true;
        sendRequest(current);
        return;
      }
      if (current.request?.message.id !== data.id) return;
      if (data.type === "error" && data.restartWorker) {
        // A failed module import is cached in this worker's module registry.
        stop(current, new Error(data.message));
        return;
      }
      const pending = takeRequest(current);
      if (data.type === "result") pending?.resolve(data.result);
      else pending?.reject(new Error(data.message));
    },
  );
  worker.addEventListener("error", (event) => {
    event.preventDefault();
    stop(current, new Error("The MathJax rendering worker stopped."));
  });
  worker.addEventListener("messageerror", () =>
    stop(
      current,
      new Error("The MathJax rendering response could not be read."),
    ),
  );
  return current;
}

/** Called by the serial equation queue. An absent result means the worker could not start. */
export async function convertInWorker(
  args: MathJaxConversion,
): Promise<RenderedEquation | undefined> {
  if (unavailable) return;
  const current = (connection ??= openWorker());
  if (!current) return;
  return new Promise((resolve, reject) => {
    current.request = {
      message: { id: nextId++, args },
      timer: setTimeout(
        () => stop(current, new Error("MathJax rendering timed out.")),
        REQUEST_TIMEOUT_MS,
      ),
      resolve,
      reject,
    };
    if (current.ready) sendRequest(current);
  });
}
