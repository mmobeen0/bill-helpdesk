import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { CasePage } from '@/features/case-detail/case-page'
import { CasesPage } from '@/features/cases/cases-page'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { ExportPage } from '@/features/export/export-page'

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'cases', element: <CasesPage /> },
      { path: 'cases/:caseId', element: <CasePage /> },
      { path: 'export', element: <ExportPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
