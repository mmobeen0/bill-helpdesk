import { CircleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center gap-2 px-6 py-10 text-center',
      className,
    )}
  >
    <div className="rounded-full bg-muted p-3 text-muted-foreground">
      <Icon className="size-5" />
    </div>
    <p className="font-medium">{title}</p>
    {description && (
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
    )}
    {action}
  </div>
)

export const ErrorState = ({
  error,
  onRetry,
}: {
  error: Error
  onRetry: () => void
}) => (
  <EmptyState
    icon={CircleAlert}
    title="Something went wrong"
    description={error.message}
    action={
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    }
  />
)
