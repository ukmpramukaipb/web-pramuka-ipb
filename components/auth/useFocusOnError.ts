"use client";

import { type RefObject, useEffect } from "react";
import type { AuthFormState } from "@/lib/auth/form-state";

/**
 * Setelah galat: fokus ke field pertama yang tidak valid, atau ke pesan galat formulir
 * (WCAG 3.3.1). Field dicari lewat `name` di dalam `formRef`.
 */
export function useFocusOnError(state: AuthFormState, formRef: RefObject<HTMLFormElement | null>, noticeRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (state.status !== "error") return;
    const firstField = state.fieldErrors ? Object.keys(state.fieldErrors)[0] : undefined;
    const el = firstField ? formRef.current?.querySelector<HTMLElement>(`[name="${firstField}"]`) : null;
    (el ?? noticeRef.current)?.focus();
  }, [state, formRef, noticeRef]);
}
