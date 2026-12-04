import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { buttonVariants } from '@overline-zebar/ui';
import { Toaster as Sonner } from 'sonner';

const toastClassNames = {
  toast:
    'bg-surface text-text border-border flex w-[var(--width)] items-center gap-3 rounded-md border p-3 shadow-lg',
  content: 'flex min-w-0 flex-1 flex-col gap-1',
  title: 'text-sm font-medium leading-4',
  description: 'text-text-muted text-sm leading-4 whitespace-pre-line',
  icon: 'flex size-4 shrink-0 items-center justify-center',
  closeButton:
    'text-text-muted hover:bg-text/10 hover:text-text order-last flex size-5 items-center justify-center rounded-sm',
  actionButton: buttonVariants({ variant: 'default', size: 'sm' }),
};

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      offset={16}
      gap={8}
      duration={4000}
      style={{ fontFamily: 'var(--font-mono), Geist Mono, monospace' }}
      icons={{
        success: <CircleCheck className="text-success size-4" />,
        error: <CircleAlert className="text-danger size-4" />,
        warning: <TriangleAlert className="text-warning size-4" />,
        info: <Info className="text-text-muted size-4" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: toastClassNames,
        closeButtonAriaLabel: 'Dismiss',
      }}
    />
  );
}
