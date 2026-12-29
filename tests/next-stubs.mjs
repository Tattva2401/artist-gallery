// Only loaded by the in-process test harness.
export function revalidatePath(path) { globalThis.studioRevalidated?.push(path); }
export function redirect(url) { throw new Error("Redirect " + url); }
export function notFound() { throw new Error("Not found"); }
export const usePathname = () => "/";
export const useRouter = () => ({});
export async function createClient() {
  return { auth: {
    async getUser() {
      if (globalThis.studioAuthOffline) throw new Error("Auth unavailable");
      return { data: { user: globalThis.studioTestUser } };
    },
    async signInWithPassword({ email, password }) {
      if (globalThis.studioAuthOffline) throw new Error("Auth unavailable");
      if (password !== "fixture") return { data: {}, error: new Error("Invalid password") };
      const user = { email, email_confirmed_at: "2026-01-01" };
      globalThis.studioTestUser = user;
      return { data: { user, session: {} }, error: null };
    },
    async signOut() {
      globalThis.studioTestUser = null;
      return { error: null };
    },
  } };
}
