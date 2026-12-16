import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Buttons.
 *
 * The solid variant carries the press: a darker edge underneath and a small
 * downward move on click (see .btn-press in globals.css). Quiet variants stay
 * flat, because not every action deserves the same weight.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors duration-100 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "btn-press bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary: "border border-border-strong bg-surface text-foreground hover:bg-surface-hover",
        outline: "border border-border bg-transparent text-foreground hover:bg-surface-hover",
        ghost: "text-foreground hover:bg-surface-hover",
        destructive: "btn-press bg-danger text-white [--color-primary-shade:var(--color-danger-foreground)]",
        link: "text-primary underline-offset-4 hover:underline",
        /** The quiet action of the home page ("Importer"): the accent, softened. */
        soft: "bg-primary-soft text-primary-soft-foreground hover:bg-nav-active",
      },
      size: {
        default: "h-10 px-4 [&_svg]:size-4",
        sm: "h-8 rounded-lg px-3 text-[13px] [&_svg]:size-3.5",
        lg: "h-12 px-6 text-[15px] [&_svg]:size-[18px]",
        icon: "size-10 [&_svg]:size-[18px]",
        "icon-sm": "size-8 rounded-lg [&_svg]:size-4",
      },
      /** pill: the round buttons of the home page, for the pages drawn after it.
       * The default keeps the rounded square the top bar was drawn with. */
      shape: {
        default: "",
        pill: "rounded-full",
      },
    },
    compoundVariants: [
      // A pill gets a little more room on its sides.
      { shape: "pill", size: "default", className: "px-5" },
      { shape: "pill", size: "sm", className: "px-3.5" },
      { shape: "pill", size: "lg", className: "px-7" },
    ],
    defaultVariants: { variant: "default", size: "default", shape: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, shape, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />;
  },
);
Button.displayName = "Button";

export { buttonVariants };
