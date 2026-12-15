// Runs one Paperback source's code. This page is listed under "sandbox" in the manifest: it has
// a unique origin, no extension APIs and no network access of its own (see its CSP), so all the
// source can do is ask the page that embeds it to fetch or store something for it.
import { PaperbackInstance, type PaperbackBridge } from '@onidoku/core';
import type { FromSandbox, ToSandbox, WithoutId } from './paperback-protocol';

let instance: PaperbackInstance | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (err: Error) => void }>();

function post(message: FromSandbox): void {
  window.parent.postMessage(message, '*');
}

function ask(message: WithoutId<Extract<FromSandbox, { kind: 'fetch' | 'state' }>>): Promise<unknown> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    post({ ...message, id } as FromSandbox);
  });
}

const bridge: PaperbackBridge = {
  userAgent: navigator.userAgent,
  fetch: (request) => ask({ kind: 'fetch', request }) as ReturnType<PaperbackBridge['fetch']>,
  getState: (key) => ask({ kind: 'state', op: 'get', key }),
  setState: async (key, value) => void (await ask({ kind: 'state', op: 'set', key, value })),
};

/** Results cross to the extension as JSON: functions, class instances and proxies don't survive cloning. */
function plain(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/** Diagnostic facts; the parent also records the sandbox frame's actual message origin. */
function sandboxContext(): string {
  const runtime = typeof chrome === 'undefined' ? undefined : chrome.runtime;
  return [
    `url=${location.href}`,
    `locationOrigin=${location.origin}`,
    `runtimeGetURLAvailable=${typeof runtime?.getURL === 'function'}`,
    `runtimeIdAvailable=${typeof runtime?.id === 'string'}`,
    `embedded=${window.parent !== window}`,
  ].join('; ');
}

async function run(message: Extract<ToSandbox, { kind: 'load' | 'call' }>): Promise<unknown> {
  if (message.kind === 'load') {
    // Test the exact capability required by Paperback before evaluating downloaded source code.
    // This distinguishes a page that missed its sandbox CSP from a source bundle that fails later.
    try {
      if (new Function('return true')() !== true) throw new Error('unexpected Function result');
    } catch (error) {
      throw new Error(`Paperback sandbox CSP preflight failed (${sandboxContext()}): ${error instanceof Error ? error.message : String(error)}`);
    }
    try {
      instance = PaperbackInstance.load(message.code, message.sourceId, bridge);
    } catch (error) {
      throw new Error(`Paperback source evaluation failed (${sandboxContext()}): ${error instanceof Error ? error.message : String(error)}`);
    }
    return true;
  }
  if (!instance) throw new Error('the source isn’t loaded');
  return plain(await instance.call(message.method, message.args));
}

window.addEventListener('message', (event: MessageEvent<ToSandbox>) => {
  if (event.source !== window.parent) return;
  const message = event.data;
  if (message?.kind === 'reply') {
    const entry = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.ok) entry?.resolve(message.value);
    else entry?.reject(new Error(message.error));
    return;
  }
  if (message?.kind !== 'load' && message?.kind !== 'call') return;
  run(message).then(
    (value) => post({ kind: 'result', id: message.id, ok: true, value }),
    (err) => post({ kind: 'result', id: message.id, ok: false, error: err instanceof Error ? err.message : String(err) }),
  );
});
