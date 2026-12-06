import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type {
  MathJaxWorkerRequest,
  MathJaxWorkerResponse,
  RenderedEquation,
} from "../src/lib/mathjax-protocol";

const { directConvert } = vi.hoisted(() => ({ directConvert: vi.fn() }));
vi.mock("../src/lib/mathjax-engine", () => ({ convert: directConvert }));

const workers: MockWorker[] = [];
class MockWorker extends EventTarget {
  requests: MathJaxWorkerRequest[] = [];
  terminated = false;

  constructor() {
    super();
    workers.push(this);
  }

  postMessage(request: MathJaxWorkerRequest) {
    this.requests.push(structuredClone(request));
  }

  terminate() {
    this.terminated = true;
  }

  receive(message: MathJaxWorkerResponse) {
    this.dispatchEvent(new MessageEvent("message", { data: message }));
  }
}

const rendered: RenderedEquation = {
  svg: "<svg/>",
  width: 30,
  height: 24,
  baseline: 16,
  fallbackGlyphs: [0x2132],
};

async function workerAt(index: number) {
  await vi.waitFor(() => expect(workers[index]).toBeDefined());
  return workers[index];
}

function finish(worker: MockWorker, index: number) {
  worker.receive({
    type: "result",
    id: worker.requests[index].id,
    result: rendered,
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("Worker", MockWorker);
  directConvert.mockReset();
  workers.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("waits for readiness, keeps requests FIFO and shares and caches the rendered result", async () => {
  const { renderEquation } = await import("../src/lib/equations");
  const first = renderEquation("x^2", "mathjax-stix2", 30, "#000000");
  const duplicate = renderEquation("x^2", "mathjax-stix2", 30, "#000000");
  const next = renderEquation("y^2", "mathjax-fira", 30, "#000000");
  const worker = await workerAt(0);
  expect(worker.requests).toEqual([]);
  worker.receive({ type: "ready" });
  expect(worker.requests.map(({ args }) => [args[0], args[2]])).toEqual([
    ["x^2", "mathjax-stix2"],
  ]);
  finish(worker, 0);
  const result = await first;
  const shared = await duplicate;
  result.fallbackGlyphs?.push(1);
  expect(shared).toEqual(rendered);
  await vi.waitFor(() => expect(worker.requests).toHaveLength(2));
  expect(worker.requests[1].args[2]).toBe("mathjax-fira");
  finish(worker, 1);
  expect(await next).toEqual(rendered);
  expect(await renderEquation("x^2", "mathjax-stix2", 30, "#000000")).toEqual(
    rendered,
  );
  expect(worker.requests).toHaveLength(2);
  expect(directConvert).not.toHaveBeenCalled();
});

it("keeps equation errors visible and does not cache them or switch renderers", async () => {
  const { renderEquation } = await import("../src/lib/equations");
  const render = () => renderEquation("x^2", "mathjax-stix2", 30, "#000000");
  const invalid = expect(render()).rejects.toThrow("Invalid TeX");
  const worker = await workerAt(0);
  worker.receive({ type: "ready" });
  worker.receive({
    type: "error",
    id: worker.requests[0].id,
    message: "Invalid TeX",
  });
  await invalid;
  const retry = render();
  await vi.waitFor(() => expect(worker.requests).toHaveLength(2));
  finish(worker, 1);
  expect(await retry).toEqual(rendered);
  expect(workers).toHaveLength(1);
  expect(directConvert).not.toHaveBeenCalled();
});

it("uses the direct renderer if the worker fails before readiness", async () => {
  directConvert.mockResolvedValue(rendered);
  const { renderEquation } = await import("../src/lib/equations");
  const first = renderEquation("x^2", "mathjax-stix2", 30, "#000000");
  const worker = await workerAt(0);
  worker.dispatchEvent(new Event("error", { cancelable: true }));
  expect(await first).toEqual(rendered);
  expect(await renderEquation("y^2", "mathjax-stix2", 30, "#000000")).toEqual(
    rendered,
  );
  expect(worker.terminated).toBe(true);
  expect(worker.requests).toEqual([]);
  expect(directConvert).toHaveBeenCalledTimes(2);
  expect(workers).toHaveLength(1);
});

it("lets a font-module load retry in a fresh worker", async () => {
  const { renderEquation } = await import("../src/lib/equations");
  const render = () => renderEquation("x^2", "mathjax-fira", 30, "#000000");
  const failed = expect(render()).rejects.toThrow(
    "Could not load the selected MathJax font",
  );
  const first = await workerAt(0);
  first.receive({ type: "ready" });
  first.receive({
    type: "error",
    id: first.requests[0].id,
    message: "Could not load the selected MathJax font (mathjax-fira).",
    restartWorker: true,
  });
  await failed;
  expect(first.terminated).toBe(true);
  const retry = render();
  const replacement = await workerAt(1);
  replacement.receive({ type: "ready" });
  finish(replacement, 0);
  expect(await retry).toEqual(rendered);
  expect(directConvert).not.toHaveBeenCalled();
});

it("terminates a stalled conversion and restarts the worker for the next request", async () => {
  vi.useFakeTimers();
  const { renderEquation } = await import("../src/lib/equations");
  const render = (source: string) =>
    renderEquation(source, "mathjax-stix2", 30, "#000000");
  const timeout = expect(render("x^2")).rejects.toThrow(/timed out/);
  const stalled = await workerAt(0);
  stalled.receive({ type: "ready" });
  const next = render("y^2");
  await vi.advanceTimersByTimeAsync(30_000);
  await timeout;
  expect(stalled.terminated).toBe(true);
  const replacement = await workerAt(1);
  replacement.receive({ type: "ready" });
  finish(replacement, 0);
  expect(await next).toEqual(rendered);
  expect(directConvert).not.toHaveBeenCalled();
});
