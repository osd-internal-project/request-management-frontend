"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { appApi } from "@/lib/api/client";
import type { CustomerContext } from "@/lib/api/call-logs/types";
import { isRegistered, type PickedCustomer } from "./record-values";

/**
 * The register's current contacts, places, contracts and assets of the customer
 * on a record being edited. Without them the form still holds what is saved.
 */
export function useCurrentCustomer(
  customerId: string | undefined,
  setCustomer: Dispatch<SetStateAction<PickedCustomer | null>>,
): void {
  useEffect(() => {
    if (!customerId) return;
    let live = true;
    void appApi<CustomerContext>(`coordination/customers/${customerId}`).then(
      (result) => {
        if (!live || !result.ok) return;
        setCustomer((now) =>
          isRegistered(now) && now.id === result.data.id ? result.data : now,
        );
      },
    );
    return () => {
      live = false;
    };
  }, [customerId, setCustomer]);
}
