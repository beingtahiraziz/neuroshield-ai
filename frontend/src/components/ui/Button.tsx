import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  size?: "default" | "small";
};

export function Button({
  children,
  variant = "primary",
  size = "default",
  ...rest
}: ButtonProps) {
  const className = [
    "btn",
    variant === "secondary" ? "btn-secondary" : "",
    variant === "danger" ? "btn-danger" : "",
    size === "small" ? "btn-small" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button className={className} {...rest}>
      {children}
    </button>
  );
}
