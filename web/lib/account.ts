import { redirect } from "next/navigation";
import { fromApi } from "./backend";
import { ApiError, signIn, type Account } from "./types";

export async function requireAccount(path: string) {
  try { return await fromApi<Account>("/account", true); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect(signIn(path));
    throw error;
  }
}
