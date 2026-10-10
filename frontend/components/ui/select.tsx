import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => (
    <div className="relative inline-flex items-center">
      <select
        ref={ref}
        className={cn(
          "h-8 appearance-none rounded-sm border border-moss-line bg-paper-2 pl-2.5 pr-7 text-sm text-ink outline-none",
          "hover:border-moss focus-visible:border-moss",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-ink-muted" />
    </div>
  )
);
Select.displayName = "Select";

export { Select };
