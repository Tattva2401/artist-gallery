"use client";

import { useState } from "react";
import type { SaleStatus } from "@prisma/client";
import { formats, units, offerIssue, readOffers, type Offer } from "@/lib/studio/offers";

export default function OfferEditor({ initial, restored, sale, dirty }: {
  initial: unknown; restored?: string; sale: SaleStatus; dirty: () => void;
}) {
  const [rows,setRows] = useState<Offer[]>(()=>restored ? JSON.parse(restored) : readOffers(initial));
  function update(next: Offer[]) { setRows(next); dirty(); }
  function edit(index:number, field:Partial<Offer>) {
    update(rows.map((r,i)=>i===index ? {...r,...field} : r));
  }
  return <section className="offer-editor" aria-label="Sizes and prices">
    <h2>Sizes and prices</h2>
    <p className="metadata">Add one row per offer. Leave the price blank to show “Price on request”.</p>
    <input type="hidden" name="offers" value={JSON.stringify(rows)}/>
    {rows.map((r,i)=>{
      const issue=offerIssue(r,rows,sale);
      return <fieldset className="offer-row" key={i}>
        <legend>Offer {i+1}</legend>
        <div className="field-pair">
          <label>Format<select value={r.type} onChange={e=>edit(i,{type:e.target.value as Offer["type"]})}>
            {formats.map(v=><option key={v}>{v}</option>)}
          </select></label>
          <label>Unit<select value={r.unit} onChange={e=>edit(i,{unit:e.target.value as Offer["unit"]})}>
            {units.map(v=><option key={v}>{v}</option>)}
          </select></label>
          <label>Width<input inputMode="decimal" maxLength={13} value={r.width} onChange={e=>edit(i,{width:e.target.value})}/></label>
          <label>Height<input inputMode="decimal" maxLength={13} value={r.height} onChange={e=>edit(i,{height:e.target.value})}/></label>
        </div>
        <label>Price (₹)<input inputMode="decimal" maxLength={13} placeholder="Optional" value={r.priceINR} onChange={e=>edit(i,{priceINR:e.target.value})}/></label>
        <label className="offer-hide"><input type="checkbox" checked={r.hidden} onChange={e=>edit(i,{hidden:e.target.checked})}/> Keep this offer private</label>
        {issue && <p role="status" className="metadata">{issue}</p>}
        <button type="button" className="text-link" onClick={()=>{
          if (!(r.width||r.height||r.priceINR) || confirm("Remove offer "+(i+1)+"? Save the painting to apply this change."))
            update(rows.filter((_,n)=>i!==n));
        }}>Remove offer</button>
      </fieldset>;
    })}
    <button className="text-link" type="button" disabled={rows.length>=100} onClick={()=>update([...rows,{
      type:rows.length?"Print":"Original", unit:rows.at(-1)?.unit??"in", width:"", height:"", priceINR:"", hidden:false,
    }])}>+ Add size and price</button>
  </section>;
}
