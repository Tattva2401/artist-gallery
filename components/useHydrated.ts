"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const client = () => true;
const server = () => false;

// Only enable controls that need client handlers once those handlers can run.
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server);
}
