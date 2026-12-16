"use client";
import React, { useId } from "react";
import { Input } from "@heroui/react";

type Props = React.ComponentProps<typeof Input> & {
  label: string;
  hint?: string;
  error?: string;
};
export default function FormField({ label, hint, error, id, ...props }: Props) {
  const generated = useId();
  const field = id ?? generated;
  const descriptions = [
    props["aria-describedby"],
    hint && field + "-hint",
    error && field + "-error",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="ah-field">
      <label htmlFor={field}>{label}</label>
      <Input
        {...props}
        className="ah-input"
        id={field}
        aria-invalid={!!error}
        aria-describedby={descriptions || undefined}
      />
      {hint && <small id={field + "-hint"}>{hint}</small>}
      {error && (
        <small role="alert" id={field + "-error"}>
          <span aria-hidden>⚠ </span>
          {error}
        </small>
      )}
    </div>
  );
}
