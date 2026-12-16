"use client";
import React from "react";
import { Button, Spinner } from "@heroui/react";

type Props = Omit<
  React.ComponentProps<typeof Button>,
  "variant" | "className" | "children"
> & {
  children: React.ReactNode;
  variant?:
    | "primary"
    | "secondary"
    | "quiet"
    | "destructive"
    | "destructive-quiet"
    | "google";
  busyLabel?: string;
};
export default function AppButton({
  children,
  variant = "primary",
  busyLabel,
  isDisabled,
  ...props
}: Props) {
  return (
    <Button
      {...props}
      className="ah-button"
      data-tone={variant}
      isDisabled={isDisabled || !!busyLabel}
      data-busy={!!busyLabel}
    >
      {busyLabel ? (
        <>
          <Spinner size="sm" aria-hidden />
          <span aria-busy="true">{busyLabel}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
