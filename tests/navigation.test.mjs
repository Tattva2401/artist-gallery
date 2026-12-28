// Exercise the same effect installed by the single editor and the batch queue.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { createJiti } from "jiti";

const { useUnsavedWork } = createJiti(import.meta.url, { tryNative:false })("../components/admin/useUnsavedWork.ts");

test("protect unsaved work through Back, Forward, reload and cleanup", t => {
  const here = "https://preview.test/admin/artworks/new";
  const away = "https://preview.test/";
  const dashboard = "https://preview.test/admin/artworks";
  const navigation = new EventTarget();
  let allow = false, prompts = 0, leaves = 0, restored = 0;
  const browser = Object.assign(new EventTarget(), {
    navigation,
    confirm() { prompts++; return allow; },
  });
  const location = new URL(here);
  const history = {
    state: { page:"editor" },
    pushState(state, unused, href) {
      assert.equal(state, this.state);
      assert.equal(href, here);
      location.href = href;
      restored++;
    },
  };
  const navigate = (url, overrides = {}) => {
    const {cancelable = true, sameDocument = true, navigationType = "traverse"} = overrides;
    return navigation.dispatchEvent(Object.assign(new Event("navigate", {cancelable}), {
      navigationType, destination:{url, sameDocument},
    }));
  };
  const pop = (url=away) => {
    location.href = url;
    browser.dispatchEvent(new Event("popstate"));
  };
  for (const [key, value] of Object.entries({window:browser,location,history,document:new EventTarget()})) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{ if(previous) Object.defineProperty(globalThis,key,previous); else delete globalThis[key]; });
  }
  let cleanup;
  t.mock.method(React, "useEffect", effect => { cleanup = effect(); });
  const Fixture = () => useUnsavedWork(true,"Discard?",()=>leaves++);
  Fixture();
  assert.equal(typeof cleanup,"function");
  assert.equal(navigate(here+"#details"),true);
  assert.equal(navigate(away,{sameDocument:false}),true);
  assert.equal(navigate(away,{navigationType:"replace"}),true);
  assert.equal(prompts,0);
  assert.equal(navigate(away),false);
  assert.deepEqual([prompts,leaves,restored],[1,0,0]);
  // Node's generic Event lacks BeforeUnloadEvent's writable returnValue.
  const unload = new Event("beforeunload",{cancelable:true});
  Object.defineProperty(unload,"returnValue",{value:false,writable:true});
  assert.equal(browser.dispatchEvent(unload),false);
  assert.equal(unload.returnValue,true);
  allow = true;
  assert.equal(navigate(away),true);
  pop();
  assert.deepEqual([prompts,leaves,restored],[2,1,0]);
  cleanup();
  allow = false;
  assert.equal(navigate(away),true);
  assert.equal(browser.dispatchEvent(new Event("beforeunload",{cancelable:true})),true);
  location.href = here;
  Fixture();
  // Browser history within the protected studio leaves Forward intact.
  for (const cancelable of [true,false]) {
    assert.equal(navigate(dashboard,{cancelable}),true);
    pop(dashboard);
    assert.equal(location.href,dashboard);
    pop(here);
  }
  assert.deepEqual([prompts,leaves,restored],[2,1,0]);
  assert.equal(navigate(away,{cancelable:false}),true);
  pop();
  assert.equal(location.href,here);
  assert.deepEqual([prompts,leaves,restored],[3,1,1]);
  cleanup();
  delete browser.navigation;
  Fixture();
  pop(dashboard);
  assert.equal(location.href,dashboard);
  assert.deepEqual([prompts,leaves,restored],[3,1,1]);
  pop("https://preview.test/admin/login");
  assert.equal(location.href,here);
  assert.deepEqual([prompts,leaves,restored],[4,1,2]);
  cleanup();
});

test("unexpected unmount retains one in-tab copy, confirmed leave and clean forms retain none", t => {
  const load = createJiti(import.meta.url,{jsx:true,tryNative:false});
  const { useInterruptedWork } = load("../components/admin/InterruptedWork.tsx");
  const path = "/admin/artworks/new";
  const fields = new FormData();
  fields.set("title","હળવો વરસાદ");
  fields.set("image",new File(["fixture"],"painting.png"));
  const copy = {kind:"editor",path,needsReview:false,data:{fields,detailsOpen:true,fileError:""}};
  const recovery = {
    copies:[],
    keep(item) { recovery.copies.push(item); },
    forget(item) { recovery.copies = recovery.copies.filter(other => item !== other); },
  };
  let cleanup;
  t.mock.method(React,"useContext",()=>recovery);
  t.mock.method(React,"useState",init=>[init()]);
  t.mock.method(React,"useCallback",fn=>fn);
  t.mock.method(React,"useRef",current=>({current}));
  t.mock.method(React,"useLayoutEffect",fn=>{ cleanup = fn(); });
  const first = useInterruptedWork(path);
  first.register(()=>copy);
  assert.equal(recovery.copies.length,0);
  cleanup(); // No leave event or approval.
  assert.deepEqual(recovery.copies,[copy]);
  assert.equal(useInterruptedWork("/admin/artworks/different").restored,undefined);
  cleanup();
  const next = useInterruptedWork(path);
  assert.equal(recovery.copies.length,0);
  assert.equal(next.restored.data.fields.get("title"),"હળવો વરસાદ");
  assert.equal(next.restored.data.fields.get("image"),fields.get("image"));
  next.register(()=>copy);
  next.discard();
  cleanup();
  assert.equal(useInterruptedWork(path).restored,undefined);
  cleanup();
  assert.equal(recovery.copies.length,0);
});

test("an interrupted copy allows studio links and warns on exit or sign-out until removed", t => {
  class Anchor {
    constructor(href) { this.href=href; }
    closest() { return this; }
    hasAttribute() { return false; }
  }
  class Logout { hasAttribute(name) { return name==="data-studio-logout"; } }
  const location = new URL("https://preview.test/admin");
  const document = new EventTarget();
  let warnings=0;
  const window = Object.assign(new EventTarget(),{confirm() { warnings++; return false; }});
  for (const [key,value] of Object.entries({location,window,document,history:{state:{}},
    Element:Anchor,HTMLAnchorElement:Anchor,HTMLFormElement:Logout})) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(previous) Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
  }
  let cleanup;
  t.mock.method(React,"useEffect",fn=>{cleanup=fn();});
  function send(type,target) {
    const event=Object.assign(new Event(type,{cancelable:true}),{button:0});
    Object.defineProperty(event,"target",{value:target});
    return document.dispatchEvent(event);
  }
  const fresh = createJiti(import.meta.url,{tryNative:false,moduleCache:false})("../components/admin/useUnsavedWork.ts");
  fresh.useUnsavedWork(true,"Discard unfinished work?",undefined,true);
  assert.equal(send("click",new Anchor("https://preview.test/admin/artworks/new")),true);
  assert.equal(send("click",new Anchor("https://preview.test/")),false);
  assert.equal(send("submit",new Logout()),false);
  assert.equal(warnings,2);
  cleanup();
  assert.equal(send("submit",new Logout()),true);
  assert.equal(warnings,2);
});
