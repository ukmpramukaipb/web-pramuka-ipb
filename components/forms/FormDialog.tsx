"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import type { ActionState } from "@/lib/services/action-state";
import { ActionForm, SubmitButton } from "./fields";

interface FormDialogProps<D> {
  /** Tombol pemicu (dibungkus DialogTrigger asChild). */
  trigger: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action: (prev: ActionState<D>, fd: FormData) => Promise<ActionState<D>>;
  submitLabel: string;
  pendingText?: string;
  submitVariant?: React.ComponentProps<typeof Button>["variant"];
  /** Nilai tersembunyi yang ikut dikirim (mis. ID). */
  hidden?: Record<string, string>;
  children?: (fieldErrors: Record<string, string>) => React.ReactNode;
  className?: string;
  /** Dipanggil setelah sukses, bersama penutupan dialog (mis. router.refresh). */
  onSuccess?: () => void;
}

/** Dialog berisi formulir Server Action; tertutup otomatis saat sukses (toast dari ActionForm). */
export function FormDialog<D = undefined>({
  trigger,
  title,
  description,
  action,
  submitLabel,
  pendingText,
  submitVariant,
  hidden,
  children,
  className,
  onSuccess,
}: FormDialogProps<D>) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={className ?? "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => {
          setOpen(false);
          onSuccess?.();
        }}>
          {(state) => (
            <>
              {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
              {children ? <FieldGroup className="gap-4 pb-4">{children(state.fieldErrors ?? {})}</FieldGroup> : null}
              <DialogFooter className="mt-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Batal
                  </Button>
                </DialogClose>
                <SubmitButton variant={submitVariant} pendingText={pendingText}>
                  {submitLabel}
                </SubmitButton>
              </DialogFooter>
            </>
          )}
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
