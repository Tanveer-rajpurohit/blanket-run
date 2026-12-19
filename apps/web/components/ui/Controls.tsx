"use client";
import type {
  InputProps,
  TextareaProps,
  SelectProps,
  ButtonProps,
  CheckboxProps,
} from "@/types/ui/type";
import Dropdown from "./Dropdown";
const focus = "outline-none focus-visible:outline-none focus:border-ice focus:ring-2 focus:ring-ice-tint";
const field = `w-full min-w-0 rounded-xl border border-ink-faint bg-white px-4 py-3 text-base leading-6 text-ink placeholder:text-ink-faint ${focus}`;
const variants = {
  plain: "",
  primary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ice px-5 py-3 text-base font-semibold text-white hover:bg-ice-press disabled:bg-line disabled:text-ink-faint",
  secondary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-ice-soft bg-white px-5 py-3 text-base font-semibold text-ice hover:border-ice hover:bg-ice-tint disabled:text-ink-faint",
  danger:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rust bg-white px-5 py-3 text-base font-semibold text-rust hover:bg-rust-tint",
};
export function Input({
  className = "",
  unstyled = false,
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      className={`${unstyled ? "w-full min-w-0 border-0 bg-transparent p-0 text-ink outline-none focus-visible:outline-none" : field} ${className}`}
    />
  );
}
export function Textarea({ className = "", ...props }: TextareaProps) {
  return <textarea {...props} className={`${field} resize-y ${className}`} />;
}
export function Select({ className = "", ...props }: SelectProps) {
  return <Dropdown {...props} className={className} />;
}
export function Button({
  className = "",
  type = "button",
  variant = "plain",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={`cursor-pointer transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] motion-reduce:transition-none disabled:active:scale-100 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice ${variants[variant]} ${className}`}
    />
  );
}
export function Checkbox({ className = "", ...props }: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      className={`size-5 shrink-0 cursor-pointer rounded border-ink-faint accent-[var(--ice)] ${focus} ${className}`}
    />
  );
}
