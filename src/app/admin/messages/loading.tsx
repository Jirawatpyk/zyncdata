import { Skeleton } from '@/components/ui/skeleton'

export default function MessagesLoading() {
  return (
    <div className="p-6" data-testid="messages-loading">
      <div className="mb-6">
        <Skeleton className="mb-2 h-8 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border p-4">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="p-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="mb-3 flex gap-4">
              <Skeleton className="h-5 w-1/6" />
              <Skeleton className="h-5 w-1/6" />
              <Skeleton className="h-5 w-1/5" />
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-5 w-1/12" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
