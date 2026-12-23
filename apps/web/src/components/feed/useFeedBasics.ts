"use client";
import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import type { Me } from "./lib";

/** Current user + department names, needed by every feed screen. */
export function useFeedBasics() {
  const [me, setMe] = useState<Me | null>(null);
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);

  useEffect(() => {
    apiJson<Me>("/users/me").then(setMe).catch(() => undefined);
    apiJson<{ id: number; name: string }[]>("/masters/departments")
      .then((d) => setDepartments([...d].sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => undefined);
  }, []);

  const deptName = useCallback(
    (id: number) => departments.find((d) => d.id === id)?.name,
    [departments],
  );
  return { me, departments, deptName };
}
