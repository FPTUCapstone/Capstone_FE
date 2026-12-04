import { redirect } from 'next/navigation';

import { ROUTES } from '@/lib/routes';

/**
 * `/admin/tours` has no page of its own: the only tour screen in the admin
 * console is the moderation queue. Send direct visits and bookmarks there
 * instead of returning a 404. Authentication is enforced by the queue page.
 */
export default function AdminToursIndexPage() {
  redirect(ROUTES.admin.tourReviews);
}
