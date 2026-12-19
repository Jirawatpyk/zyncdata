import { requireAuth } from '@/lib/auth/guard'
import ContactMessagesTable from './_components/ContactMessagesTable'

export const metadata = {
  title: 'Messages | Admin | zyncdata',
}

export default async function MessagesPage() {
  await requireAuth('admin')

  return (
    <div className="p-6" data-testid="messages-page">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Messages</h1>
        <p className="text-sm text-muted-foreground">
          Messages sent from the landing page contact forms
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <ContactMessagesTable />
      </div>
    </div>
  )
}
