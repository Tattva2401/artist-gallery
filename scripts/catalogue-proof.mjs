// Pass an already authorised PostgreSQL session inside a read-only, repeatable
// snapshot. Keep the resulting checksums private. Never select raw customer rows.
const required = ["Artwork", "Order", "OrderItem", "PrintVariant", "_prisma_migrations"];
const allowed = new Set([...required, "Address", "Commission", "CommissionRequest"]);

export async function catalogueProof(tx) {
  const { rows:[settings] } = await tx.query(`
    SELECT current_setting('transaction_read_only') AS ro,
           current_setting('transaction_isolation') AS isolation`);
  if (settings.ro !== "on" || !["repeatable read", "serializable"].includes(settings.isolation)) {
    throw new Error("A consistent read-only transaction is required");
  }
  // Fail instead of silently hashing a subset when policies filter this role.
  for (const setting of ["row_security = off", "search_path = pg_catalog",
    "timezone = 'UTC'", "datestyle = 'ISO, YMD'", "extra_float_digits = 3"]) {
    await tx.query("SET LOCAL " + setting);
  }
  const { rows } = await tx.query(`
    SELECT relname AS name FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','f')
    ORDER BY relname COLLATE "C"`);
  const names = new Set(rows.map(row => row.name));
  if (required.some(name => !names.has(name)) || !(names.has("Commission") || names.has("CommissionRequest")) ||
      rows.some(row => !allowed.has(row.name))) throw new Error("Unexpected catalogue layout");

  // The small studio tables fit in a single aggregate per table. PostgreSQL
  // serializes the complete row before hashing, retaining sub-millisecond times.
  const proof = {};
  for (const name of names) {
    const { rows:[result] } = await tx.query(`
      SELECT count(*)::int AS records, encode(sha256(convert_to(
        coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id::text COLLATE "C"), '[]')::text,
        'UTF8')), 'hex') AS sha256
      FROM public."${name}" AS t`);
    proof[name] = result;
  }
  const { rows:[links] } = await tx.query(`
    SELECT EXISTS (
      SELECT FROM public."OrderItem" i
      LEFT JOIN public."Order" o ON o.id=i."orderId"
      LEFT JOIN public."Artwork" a ON a.id=i."artworkId"
      WHERE o.id IS NULL OR a.id IS NULL
    ) OR EXISTS (
      SELECT FROM public."PrintVariant" v
      LEFT JOIN public."Artwork" a ON a.id=v."artworkId" WHERE a.id IS NULL
    ) AS broken`);
  if (links.broken) throw new Error("Broken catalogue relationship");
  return proof;
}
