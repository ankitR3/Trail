import { Suspense } from 'react';
import type { Metadata } from 'next';
import Dashboard from '@/src/components/dashboard/Dashboard';
import DashboardLoading from '@/src/components/dashboard/DashboardLoading';

export const metadata: Metadata = {
  title: 'Dashboard · Trail',
};

// Dashboard reads the URL's search params, which Next.js requires inside a Suspense boundary
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <Dashboard />
    </Suspense>
  );
}
