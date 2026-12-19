"use client";
import type {
  InputProps,
  TextareaProps,
  SelectProps,
  ButtonProps,
  CheckboxProps,
} from "@/types/ui/type";
import Dropdown from "./Dropdown";
const focus = "outline-none focus-visible:outline-none focus:border-ink";
const field = `w-full min-w-0 rounded-lg border border-ink-faint bg-frost-raised px-3 py-3 text-base leading-6 text-ink placeholder:text-ink-faint ${focus}`;
const variants = {
  plain: "",
  primary:
    "inline-flex min-h-11 items-center justify-center gap-6 rounded-lg bg-ember px-4 py-3 text-sm font-normal text-frost-raised hover:bg-ember-press disabled:bg-line disabled:text-ink-faint",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-6 rounded-lg border border-ink-faint bg-frost-raised px-4 py-3 text-sm font-normal text-ink hover:bg-frost disabled:text-ink-faint",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-6 rounded-lg border border-rust bg-rust-tint px-4 py-3 text-sm font-normal text-rust hover:bg-frost-raised",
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
      className={`cursor-pointer transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] motion-reduce:transition-none disabled:active:scale-100 disabled:cursor-not-allowed outline-none focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--ember)] ${variants[variant]} ${className}`}
    />
  );
}
export function Checkbox({ className = "", ...props }: CheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      className={`size-5 shrink-0 cursor-pointer rounded border-ink-faint accent-[var(--ember)] ${focus} ${className}`}
    />
  );
}
