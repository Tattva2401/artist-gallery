// Coordinates use the January logo's original proportions. Each section pivots
// at the flower's heart. Closed shapes keep their own colour as the fan opens.
const pieces = [
  ["root", "M501 384Q464 439 508 501Q539 546 540 563H551Q556 541 576 511Q627 446 584 386Z"],
  ["top", "M479 179C482 153 522 110 540 55L544 55C560 110 598 147 602 178C614 236 552 269 543 286Q468 226 479 179Z"],
  ["highL", "M413 139Q454 152 482 176C482 214 521 217 521 290L425 242Q432 179 413 139Z"],
  ["highR", "M668 137Q627 149 599 176C599 214 562 224 563 290L659 242Q651 176 668 137Z"],
  ["sideL", "M310 374Q383 328 494 380Q392 441 310 374Z"],
  ["sideR", "M776 374Q706 329 590 380Q699 441 776 374Z"],
  ["baseL", "M325 469Q382 376 457 376L526 392C491 411 495 451 488 446Q437 476 385 462Q355 458 325 469Z"],
  ["baseR", "M766 468Q705 370 638 375L568 391C604 413 597 447 602 445Q650 475 710 461Q742 458 766 468Z"],
  ["wingL", "M293 240Q339 228 390 252C409 300 443 356 514 394C439 393 371 382 349 315Q336 271 293 240Z"],
  ["wingR", "M792 239Q743 226 695 252C675 302 640 355 571 394C651 389 716 380 736 313Q752 259 792 239Z"],
  ["innerL", "M370 205Q429 212 487 266C466 320 478 364 533 398C462 396 401 345 389 263Q385 224 370 205Z"],
  ["innerR", "M714 201Q652 213 598 266C621 320 606 368 553 399C622 392 684 337 695 257Q699 220 714 201Z"],
  ["heart", "M541 160C524 193 470 259 475 321C477 368 509 397 544 399Q607 390 610 327C617 268 567 205 541 160Z"],
] as const;

// The brand lettering is drawn independently so it can appear over ivory.
const T = "M0 0H56L57 17H53C51 7 49 5 41 5H34V54Q34 62 44 62V66H12V62Q22 62 22 54V5H14C7 5 5 7 3 17H0Z";
const A = "M0 66V62Q6 62 10 54L33 0H38L62 55Q65 62 71 62V66H41V62Q52 62 48 54L44 44H20L16 54Q13 62 23 62V66ZM22 39H42L32 15Z";
const V = "M0 0H30V4Q21 4 24 12L40 52L55 13Q58 5 49 4V0H72V4Q66 4 62 13L40 67H34L10 12Q7 4 0 4Z";
export default function Bloom() {
  return <svg viewBox="0 0 1086 864" className="bloom" aria-hidden="true">
    <defs>
      <pattern id="inlay" width="1086" height="864" patternUnits="userSpaceOnUse">
        <image href="/january-logo.jpeg" width="1086" height="864" preserveAspectRatio="none"/>
      </pattern>
      <linearGradient id="aqua" x2="0" y2="1">
        <stop stopColor="#365686"/><stop offset=".51" stopColor="#22dcd4"/><stop offset="1" stopColor="#19e9b7"/>
      </linearGradient>
      <linearGradient id="honey" x2=".25" y2="1">
        <stop stopColor="#f44a09"/><stop offset=".5" stopColor="#ffb309"/><stop offset="1" stopColor="#fff744"/>
      </linearGradient>
    </defs>
    <g stroke="#1c0e0b" strokeWidth="6" strokeLinejoin="round">
      {pieces.map(([part,d],i) => <g key={part} data-petal={part}>
        <path d={d} fill={i%2 ? "url(#honey)" : "url(#aqua)"}/>
        <path d={d} fill="url(#inlay)"/>
        {part==="heart" && <g data-crest="" fill="#1c0e0b" strokeWidth="9">
          <path d="M525 389Q539 342 518 282L543 308L566 281Q547 343 562 389L544 397Z" fill="url(#honey)"/>
          <path d="M533 242L532 220M547 242L547 207"/>
          <circle cx="531" cy="217" r="4"/><circle cx="547" cy="207" r="4"/>
          <path d="M514 277L520 252Q539 233 564 251L572 278L542 312Z" fill="url(#aqua)"/>
        </g>}
      </g>)}
    </g>
    <g data-lettering="" fill="#14243a" fillRule="evenodd">
      {[T,A,T,T,V,A].map((d,i)=><path d={d} key={i} transform={`translate(${[313,384,469,545,617,702][i]} 590)`}/>)}
      <text x="547" y="729" textAnchor="middle" fontWeight="550" fontSize="44" letterSpacing="9" textLength="374" lengthAdjust="spacingAndGlyphs">ART STUDIO</text>
      <path d="M325 765H504M581 765H760" stroke="#14243a" strokeWidth="3"/>
      {[307,515,565,771].map(x=><rect x={x} y="762" width="7" height="6" key={x}/>)}
      <path d="M543 758Q531 758 526 767Q536 768 543 758Q534 769 543 776Q552 769 543 758Q548 768 560 767Q555 758 543 758Z" fill="none" stroke="#14243a" strokeWidth="2.8"/>
    </g>
  </svg>;
}
