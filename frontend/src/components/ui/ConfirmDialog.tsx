"use client";
import { useId, useRef } from "react";
import AppButton from "./AppButton";

type Props = {
  trigger: string;
  title: string;
  message: string;
  action: string;
  onConfirm: () => void;
  destructive?: boolean;
};
export default function ConfirmDialog({
  trigger,
  title,
  message,
  action,
  onConfirm,
  destructive,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <AppButton
        variant={destructive ? "destructive-quiet" : "secondary"}
        aria-haspopup="dialog"
        onPress={() => ref.current?.showModal()}
      >
        {trigger}
      </AppButton>
      <dialog
        ref={ref}
        className="ah-confirm"
        aria-labelledby={id}
        aria-describedby={id + "-message"}
      >
        <h2 id={id}>{title}</h2>
        <p id={id + "-message"}>{message}</p>
        <div className="flex flex-wrap justify-end gap-3 mt-6">
          <AppButton variant="secondary" onPress={() => ref.current?.close()}>
            Cancel
          </AppButton>
          <AppButton
            variant={destructive ? "destructive" : "primary"}
            onPress={() => {
              ref.current?.close();
              onConfirm();
            }}
          >
            {action}
          </AppButton>
        </div>
      </dialog>
    </>
  );
}
