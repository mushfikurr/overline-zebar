import { useConfigNotices } from '@overline-zebar/config';
import { Button } from '@overline-zebar/ui';
import { TriangleAlert, X } from 'lucide-react';

const noticeTitles = {
  'reset-paths': 'Settings were reset',
  'defaults-in-memory': "Couldn't read your config",
  'save-failed': 'Change not saved',
} as const;

export function ConfigNotices() {
  const notices = useConfigNotices((state) => state.notices);
  const dismiss = useConfigNotices((state) => state.dismiss);

  if (notices.length === 0) return null;

  return (
    <div className="shrink-0">
      {notices.map((notice) => (
        <div
          key={notice.id}
          role="alert"
          className="bg-background-deeper text-text"
        >
          <div className="flex items-start gap-3 px-4 py-3">
            <TriangleAlert
              aria-hidden="true"
              className="text-warning size-4 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-4">
                {noticeTitles[notice.kind]}
              </p>
              <p className="mt-1 text-sm leading-4">{notice.message}</p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              className="-mt-1 -mr-3 shrink-0 hover:bg-text/10"
              aria-label="Dismiss notice"
              onClick={() => dismiss(notice.id)}
            >
              <X />
            </Button>
          </div>
          <div className="bg-text/10 h-px" />
        </div>
      ))}
    </div>
  );
}
