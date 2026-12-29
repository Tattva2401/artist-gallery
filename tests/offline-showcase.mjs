// Private review output only. Take captions and display-size images from the
// same verified, synthetic public gallery as the layout proofs.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const css = `
*{box-sizing:border-box}
body{margin:0;background:#faf7ef;color:#102945;font:15px/1.5 system-ui,sans-serif}
main{width:min(92%,1240px);margin:auto}
a{color:inherit;text-underline-offset:5px}
a:focus-visible{outline:3px solid #865b1f;outline-offset:4px}
header,nav,footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 16px}
header{padding:22px 0;border-bottom:1px solid #c7b797}
h1,h2{font:normal clamp(24px,3.2vw,44px)/1.18 Georgia,serif;margin:0;overflow-wrap:anywhere}
small{font-size:13px;color:#6e5125}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:32px 24px;margin:30px 0 60px}
.grid a{display:block;min-width:0;text-decoration:none;scroll-margin-top:20px}
.grid a:hover span{text-decoration:underline}
.grid span{display:block;font:normal 21px/1.4 Georgia,serif;margin-top:8px;overflow-wrap:anywhere}
img{display:block;object-fit:contain;width:100%;background:#f1ede3}
.grid img{aspect-ratio:1.16}
.work{display:none;scroll-margin-top:8px}
.work:target{display:block}
.work:target~.grid{display:none}
.work img{height:68vh;height:68svh}
nav a{display:inline-flex;align-items:center;min-height:48px}
nav{margin-block:6px}
footer{padding:16px 0 28px}
footer h2{font-size:clamp(22px,2.6vw,32px)}
@media(max-height:500px){.work img{height:57svh}footer{padding-block:8px}}
`;

export function offlineShowcase(works) {
  if (!works.length) throw new Error("Missing offline paintings");
  const picture = (bytes, alt) => {
    if (!bytes?.length) throw new Error("Missing offline image");
    const src = "data:image/webp;base64," + bytes.toString("base64");
    // The album is fully embedded. Avoid duplicate image preloads.
    return h("img",{src, alt, loading:"lazy"});
  };
  const count = works.length;
  const number = n => (n+count)%count+1;
  const grid = works.map(({title,thumb},i) =>
    h("a",{key:i,id:"tile-"+(i+1),href:"#work-"+(i+1)},picture(thumb,""),h("span",null,title)));
  const views = works.map(({title,altText,full},i) =>
    h("section",{className:"work",id:"work-"+(i+1),key:i,tabIndex:-1,"aria-labelledby":"title-"+i},
      h("nav",{"aria-label":"Painting navigation"},
        h("a",{href:"#tile-"+(i+1)},"All paintings"),
        h("a",{href:"#work-"+number(i-1)},"Previous"),
        h("a",{href:"#work-"+number(i+1)},"Next")),
      picture(full,altText),
      h("footer",null,h("h2",{id:"title-"+i},title),h("small",null,(i+1)+" / "+count+" · Working title"))));
  return '<!doctype html>'+renderToStaticMarkup(h("html",{lang:"en"},
    h("head",null,h("meta",{charSet:"utf-8"}),
      h("meta",{name:"viewport",content:"width=device-width,initial-scale=1"}),
      h("meta",{httpEquiv:"Content-Security-Policy",content:"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}),
      h("title",null,"Tattva Art Studio · Private collection"),h("style",null,css)),
    h("body",null,h("main",null,h("header",null,h("div",null,h("h1",null,"Tattva Art Studio"),
      h("div",null,"Paintings by Kavita Brijesh Rajput")),h("small",null,"Private preview · Working titles")),
      views,h("div",{className:"grid"},grid)))));
}
