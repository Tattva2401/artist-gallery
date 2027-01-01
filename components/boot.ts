// Run before paint. A missing script or blocked storage leaves the gallery usable.
export const boot = `(() => {
  const html=document.documentElement;
  try {
    if (sessionStorage.getItem("studio-welcome-jan")) return;
  } catch {}
  if (location.pathname!=="/" || location.hash || location.search ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      performance.getEntriesByType("navigation")[0]?.type==="back_forward") return;
  html.dataset.arriving="yes";
  setTimeout(()=>{if(!document.querySelector(".arrival.in-motion")) delete html.dataset.arriving},5000);
})();`;
