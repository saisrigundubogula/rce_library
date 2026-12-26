// Session cache owner: every sign-in/sign-out flows through here so no other
// account's react-query cache can leak into the next one.

import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet, apiPost } from "./api";
import { queryClient } from "./queryClient";
import type { User } from "./types";

export const ME_KEY = ["me"] as const;

export function isLibrarianRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "librarian";
}

export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<User | null> => {
      try {
        return (await apiGet<User | null>("/auth/me")) ?? null;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export async function beginSession(user: User): Promise<void> {
  queryClient.setQueryData(ME_KEY, user);
  await queryClient.invalidateQueries();
}

export type LoginPortal = "student" | "librarian";

export async function login(identifier: string, password: string, portal?: LoginPortal): Promise<User> {
  const res = await apiPost<{ user: User }>("/auth/login", { identifier, password, portal });
  await beginSession(res.user);
  return res.user;
}

export async function register(input: {
  full_name: string;
  student_id: string;
  email: string;
  department: string;
  year_of_study: string;
  password: string;
}): Promise<User> {
  const res = await apiPost<{ user: User }>("/auth/register", input);
  await beginSession(res.user);
  return res.user;
}

export async function endSession(redirect: string): Promise<void> {
  try {
    await apiPost("/auth/logout");
  } finally {
    // Wipe every cached query before the next identity renders — then hard-navigate.
    queryClient.clear();
    window.location.assign(redirect);
  }
}
