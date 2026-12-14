import { notFound, redirect } from 'next/navigation';
import { checkoutReturn } from '../../../../lib/course-links.mjs';
import { previewCourse } from '../../../../lib/curriculum.mjs';
import { store } from '../../../../lib/local.mjs';

export default async function FormerCheckout({ params, searchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const course = store().current(id);
  if (!course) notFound();
  redirect(checkoutReturn(previewCourse(course), query));
}
