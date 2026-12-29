"use client";

import { useEffect } from "react";

// Navigation API types are absent from the current project's DOM declarations.
type TraversalEvent = Event & {
  navigationType?: string;
  destination?: { sameDocument: boolean; url: string };
};

// Keep text and files in this tab only. Request a native unload warning for
// reload, tab close and cross-document Back. Browsers can suppress it.
export function useUnsavedWork(active: boolean, message: string, onLeave?: () => void, parked = false) {
  useEffect(() => {
    if (!active) return;
    const here = new URL(location.href);
    const currentState = history.state;
    const samePage = (url: URL) =>
      url.origin === here.origin && url.pathname === here.pathname && url.search === here.search;
    const inStudio = (url: URL) => url.origin === here.origin &&
      (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) &&
      url.pathname !== "/admin/login";
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function confirmLeave(event: Event) {
      if (window.confirm(message)) {
        onLeave?.();
        return true;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      return false;
    }
    function link(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element && event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const destination = new URL(anchor.href);
      if (destination.origin === here.origin && !samePage(destination) && !(parked && inStudio(destination))) confirmLeave(event);
    }
    function signOut(event: SubmitEvent) {
      if (event.target instanceof HTMLFormElement && event.target.hasAttribute("data-studio-logout")) confirmLeave(event);
    }
    // Within the dashboard let history commit normally. InterruptedWork
    // preserves the form there. Cancelling a traversal can leave Safari's
    // address bar on the destination and a pushState would remove Forward.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    let approved: string | undefined;
    function beforeTraverse(event: TraversalEvent) {
      if (event.navigationType !== "traverse") return;
      approved = undefined;
      if (!event.cancelable || event.defaultPrevented || !event.destination?.sameDocument) return;
      const destination = new URL(event.destination.url);
      if (!samePage(destination) && !inStudio(destination) && confirmLeave(event)) approved = destination.href;
    }
    function traverse(event: PopStateEvent) {
      const alreadyConfirmed = approved === location.href;
      approved = undefined;
      if (alreadyConfirmed) return;
      const destination = new URL(location.href);
      if (samePage(destination) || inStudio(destination) || confirmLeave(event)) return;
      // Last resort when the destination would unmount the protected layout.
      history.pushState(currentState, "", here.href);
    }
    const capture = { capture: true };
    navigation?.addEventListener("navigate", beforeTraverse);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", traverse, capture);
    document.addEventListener("click", link, capture);
    document.addEventListener("submit", signOut, capture);
    return () => {
      navigation?.removeEventListener("navigate", beforeTraverse);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", traverse, capture);
      document.removeEventListener("click", link, capture);
      document.removeEventListener("submit", signOut, capture);
    };
  }, [active, message, onLeave, parked]);
}
