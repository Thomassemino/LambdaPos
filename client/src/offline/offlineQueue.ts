import localforage from "localforage";

export type QueuedOperation = {
  id: string;
  type: "sale:create" | "sync:ack";
  payload: unknown;
  createdAt: string;
};

const store = localforage.createInstance({ name: "lambdapos", storeName: "offline_queue" });
const QUEUE_KEY = "operations";

export async function getQueuedOperations(): Promise<QueuedOperation[]> {
  return (await store.getItem<QueuedOperation[]>(QUEUE_KEY)) ?? [];
}

export async function enqueueOperation(operation: Omit<QueuedOperation, "createdAt">) {
  const queue = await getQueuedOperations();
  const next = [...queue, { ...operation, createdAt: new Date().toISOString() }];
  await store.setItem(QUEUE_KEY, next);
  window.dispatchEvent(new CustomEvent("lambdapos-queue-change", { detail: next.length }));
  return next;
}

export async function removeQueuedOperation(id: string) {
  const queue = await getQueuedOperations();
  const next = queue.filter((operation) => operation.id !== id);
  await store.setItem(QUEUE_KEY, next);
  window.dispatchEvent(new CustomEvent("lambdapos-queue-change", { detail: next.length }));
  return next;
}
